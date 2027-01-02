/**
 * Activity (/settings/audit): one unified feed newest first, grouped by school
 * day, merging people/access, academics, and (when permitted) finance audit.
 * Org admins see every school; principals/VPs see their schools; everyone else
 * sees "My activity" (`scope=mine`), with a "My classes" toggle for teachers.
 */

import { useCallback, useMemo } from 'react'
import { Navigate, useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { readApiError } from '@edforge/api-client/errors'
import { useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { useUserDisplayNames } from '@edforge/finance-services'
import { useTranslation } from '@edforge/i18n'
import { Button, DataTable, EmptyState, InlineAlert, useTableUrlState, type ListSearch } from '@edforge/ui'
import { SettingsFrame } from '@/components/settings/SettingsShared'
import { activitySheet } from '@/components/settings/audit/activity-sheet'
import { academicAuditItems, financeAuditItems, peopleAuditItems, type AuditItemContext } from '@/components/settings/audit/audit-items'
import {
  AUDIT_EMPTY_PAGES_FOLLOWED,
  auditKeys,
  useFollowEmptyPages,
  useAcademicAudit,
  useFinanceAudit,
  usePeopleAudit,
  type AcademicAuditFilters,
  type AuditQuery,
  type FinanceAuditFilters,
  type PeopleAuditFilters,
} from '@/hooks/useAudit'
import { useNamesakeNames } from '@/hooks/useNamesakeNames'
import { useRecordNames } from '@/hooks/useRecordNames'
import { academicRecordRefs, peopleRecordRefs } from '@/lib/audit-subjects'
import { auditSince, dayHeading, dayRangeInstants, groupByDay, mergeAuditEntries, personFilter, validateAuditSearch, type AuditArea } from '@/lib/audit-trail'
import { schoolsWithRole } from '@/lib/school-roles'
import { useShell } from '@/lib/shell-context'
import { isFilterRefusal, type Translate } from '@/lib/users-access'
import { useAuthStore } from '@/stores/auth.store'

const CLASS_ACTIVITY_ACTION = /^(SECTION_|SCHOOL_ATTENDANCE_|GRADE_)/

export function AuditTrailContent({ embedded = false }: { embedded?: boolean }) {
  const { t: translate, i18n } = useTranslation('settings')
  const t: Translate = useCallback((key, values) => translate(key, values), [translate])
  const language = i18n.language ?? 'en'
  const user = useAuthStore((s) => s.user)
  const { availableSchools, activeSchoolId } = useShell()
  const { today } = useSchoolDate()
  const timeZone = useSchoolSettings()?.timezone
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const raw = useSearch({ strict: false }) as Record<string, unknown>
  const search = validateAuditSearch(raw)
  const go = useCallback(
    (patch: ListSearch) =>
      void navigate({
        to: embedded ? '/settings/organization/access' : '/settings/audit',
        search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch, tab: embedded ? 'activity' : undefined })) as never,
        replace: true,
      }),
    [navigate, embedded],
  )
  const urlSheet = useMemo(() => activitySheet({ t, label: '', areas: [], classes: true, schools: { all: '', choices: [] }, people: [] }), [t])
  const url = useTableUrlState({ ...raw, area: search.area ?? (search.tab === 'academics' ? 'academics' : undefined) }, go, urlSheet)
  const area: AuditArea = (url.preset as AuditArea | undefined) ?? 'all'

  const isTenantAdmin = user?.globalRole === 'TenantAdmin'
  const leaderSchools = useMemo(
    () => [...new Set([...schoolsWithRole(user, 'Principal'), ...schoolsWithRole(user, 'VicePrincipal')])],
    [user],
  )
  const teacherSchools = useMemo(() => schoolsWithRole(user, 'Teacher'), [user])
  const financeSchools = useMemo(() => schoolsWithRole(user, 'Accountant'), [user])

  const isLeader = isTenantAdmin || leaderSchools.length > 0
  const isMineOnly = !isLeader
  const isTeacher = isMineOnly && teacherSchools.length > 0
  const myClasses = isTeacher && area === 'classes'
  const canReadFinance = isTenantAdmin || leaderSchools.length > 0 || financeSchools.length > 0

  const schools = useMemo(
    () =>
      availableSchools
        .filter((s) =>
          isTenantAdmin
            ? true
            : leaderSchools.length > 0
              ? leaderSchools.includes(s.id)
              : teacherSchools.includes(s.id) || financeSchools.includes(s.id),
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [availableSchools, isTenantAdmin, leaderSchools, teacherSchools, financeSchools],
  )
  const schoolName = useMemo(() => {
    const names = new Map(availableSchools.map((s) => [s.id, s.name]))
    return (schoolId: string) => names.get(schoolId)
  }, [availableSchools])

  const fallbackSchool = schools.find((s) => s.id === activeSchoolId)?.id ?? schools[0]?.id ?? activeSchoolId ?? undefined
  const schoolId =
    search.school && schools.some((s) => s.id === search.school)
      ? search.school
      : !isTenantAdmin
        ? fallbackSchool
        : undefined
  const academicSchoolId = schoolId ?? fallbackSchool ?? ''

  const range = useMemo(() => dayRangeInstants({ from: auditSince(search.when, today) }, timeZone), [search.when, today, timeZone])

  const wantPeople = !myClasses && (area === 'all' || area === 'people' || area === 'signins')
  const wantAcademics = (area === 'all' || area === 'academics' || myClasses) && !!academicSchoolId
  const wantFinance = !myClasses && canReadFinance && (area === 'all' || area === 'finance')

  const scope = isMineOnly ? ('mine' as const) : undefined

  const peopleFilters = useMemo<PeopleAuditFilters>(
    () => ({ ...(schoolId && { schoolId }), ...(scope && { scope }), ...personFilter(search.person), ...range }),
    [schoolId, scope, search.person, range],
  )
  const academicFilters = useMemo<AcademicAuditFilters>(
    () => ({ schoolId: academicSchoolId, ...(scope && { scope }), ...range }),
    [academicSchoolId, scope, range],
  )
  const financeFilters = useMemo<FinanceAuditFilters>(
    () => ({
      ...(schoolId && { schoolId }),
      ...(search.person?.startsWith('user:') ? { operatorId: search.person.slice('user:'.length) } : {}),
      ...range,
    }),
    [schoolId, search.person, range],
  )

  const people = usePeopleAudit(peopleFilters, !!user && wantPeople)
  const academics = useAcademicAudit(academicFilters, !!user && wantAcademics)
  const finance = useFinanceAudit(financeFilters, !!user && wantFinance)

  const peopleEvents = useMemo(() => people.data?.pages.flatMap((p) => p.items) ?? [], [people.data])
  const academicEvents = useMemo(() => academics.data?.pages.flatMap((p) => p.items) ?? [], [academics.data])
  const financeEvents = useMemo(() => finance.data?.pages.flatMap((p) => p.items) ?? [], [finance.data])

  const userIds = useMemo(
    () => [
      ...peopleEvents.flatMap((e) => [e.actor.kind === 'user' ? e.actor.userId : undefined, e.subject.userId]),
      ...academicEvents.map((e) => e.changedBy),
      ...financeEvents.map((e) => e.operatorId),
    ],
    [peopleEvents, academicEvents, financeEvents],
  )
  const names = useNamesakeNames(useUserDisplayNames(userIds))
  const recordRefs = useMemo(
    () => [...peopleRecordRefs(peopleEvents), ...academicRecordRefs(academicEvents)],
    [peopleEvents, academicEvents],
  )
  const recordName = useRecordNames(recordRefs)
  const ctx: AuditItemContext = useMemo(
    () => ({ t, language, timeZone, schoolName, nameOf: (userId: string) => names[userId], recordName }),
    [t, language, timeZone, schoolName, names, recordName],
  )

  const peopleItems = useMemo(() => {
    if (!wantPeople) return []
    const mapped = peopleAuditItems(peopleEvents, ctx)
    if (area === 'signins') return mapped.filter((e) => e.area === 'signins')
    return mapped
  }, [wantPeople, peopleEvents, ctx, area])

  const academicItems = useMemo(() => {
    if (!wantAcademics) return []
    const events = myClasses ? academicEvents.filter((e) => CLASS_ACTIVITY_ACTION.test(e.action)) : academicEvents
    return academicAuditItems(events, ctx)
  }, [wantAcademics, myClasses, academicEvents, ctx])

  const financeItems = useMemo(() => (wantFinance ? financeAuditItems(financeEvents, ctx) : []), [wantFinance, financeEvents, ctx])

  const mergedItems = useMemo(
    () => mergeAuditEntries(peopleItems, academicItems, financeItems),
    [peopleItems, academicItems, financeItems],
  )

  const groups = useMemo(() => {
    let at = 0
    return groupByDay(mergedItems, timeZone).map(({ day, entries }) => {
      const head = { at, label: dayHeading(day, { today, language, t }) }
      at += entries.length
      return head
    })
  }, [mergedItems, timeZone, today, language, t])

  const activeQueries: AuditQuery[] = [
    ...(wantPeople ? [people] : []),
    ...(wantAcademics ? [academics] : []),
    ...(wantFinance ? [finance] : []),
  ]
  const trailingEmpty = useFollowEmptyPages(activeQueries[0] ?? people)

  if (!user) return <Navigate to="/login" />

  const selectedPerson = search.person?.startsWith('user:') ? search.person.slice('user:'.length) : undefined
  const personIds = [
    ...new Set([
      ...(selectedPerson ? [selectedPerson] : []),
      ...peopleEvents.flatMap((e) => (e.subject.userId ? [e.subject.userId] : [])),
    ]),
  ]
  const personOptions = personIds
    .map((id) => ({ value: `user:${id}`, label: names[id] ?? t('audit.toolbar.unnamed') }))
    .sort((a, b) => a.label.localeCompare(b.label))


  const refusalOf = (err: unknown) => {
    const { code, status } = readApiError(err)
    if (code === 'PEOPLE_AUDIT_FORBIDDEN') return t('audit.activity.peopleForbidden')
    if (code === 'ACADEMIC_AUDIT_SCHOOL_ONLY' || (status === 403 && !code)) return t('audit.academics.forbidden')
    return null
  }

  const restartAll = () => {
    if (wantPeople) void queryClient.resetQueries({ queryKey: auditKeys.people(peopleFilters) })
    if (wantAcademics) void queryClient.resetQueries({ queryKey: auditKeys.academics(academicFilters) })
    if (wantFinance) void queryClient.resetQueries({ queryKey: auditKeys.finance(financeFilters) })
  }

  const emptyMessage = myClasses ? t('audit.activity.myClassesEmpty') : isMineOnly ? t('audit.activity.myActivityEmpty') : t('audit.activity.empty')
  const feedLabel = isMineOnly ? (myClasses ? t('audit.activity.myClasses') : t('audit.activity.myActivity')) : t('audit.activity.title')

  const sheet = activitySheet({
    t,
    label: feedLabel,
    areas: ['people', 'academics', ...(canReadFinance ? (['finance'] as const) : []), 'signins'],
    classes: isTeacher,
    schools: isMineOnly
      ? undefined
      : isTenantAdmin
        ? { all: t('audit.toolbar.allSchools'), choices: schools.map((s) => ({ value: s.id, label: s.name })) }
        : schools.length > 1
          ? { all: schoolName(fallbackSchool ?? '') ?? t('audit.toolbar.allSchools'), choices: schools.filter((s) => s.id !== fallbackSchool).map((s) => ({ value: s.id, label: s.name })) }
          : undefined,
    people: isMineOnly ? undefined : personOptions,
  })

  const allPending = activeQueries.length > 0 && activeQueries.every((q) => q.isPending)
  const firstError = activeQueries.find((q) => q.isError && !q.data)?.error
  const allFailed = activeQueries.length > 0 && activeQueries.every((q) => q.isError && !q.data)
  const staleCursor = activeQueries.some((q) => q.isFetchNextPageError && readApiError(q.error).code === 'INVALID_CURSOR')
  const hasMore = activeQueries.some((q) => q.hasNextPage && !(q.isFetchNextPageError && readApiError(q.error).code === 'INVALID_CURSOR'))
  const fetchingMore = activeQueries.some((q) => q.isFetchingNextPage)
  const olderFailed = activeQueries.some((q) => q.isFetchNextPageError)
  const loadOlder = () => {
    for (const q of activeQueries) if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage()
  }

  const noSchool = area === 'academics' && !academicSchoolId
  const stillLooking = mergedItems.length === 0 && hasMore && trailingEmpty >= AUDIT_EMPTY_PAGES_FOLLOWED
  const state = noSchool
    ? 'empty'
    : mergedItems.length > 0
      ? null
      : allFailed
        ? 'error'
        : stillLooking
          ? 'empty'
          : allPending || hasMore
            ? 'loading'
            : url.narrowed
              ? 'filtered'
              : 'empty'
  const refusal = allFailed && firstError ? refusalOf(firstError) : null
  const stateView =
    state === 'error' ? (
      refusal ? (
        <InlineAlert variant="warning">{refusal}</InlineAlert>
      ) : isFilterRefusal(firstError) ? (
        <InlineAlert variant="warning">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t('listFilters.invalid')}
            <Button variant="outline" size="sm" onClick={url.clear}>{t('audit.toolbar.clear')}</Button>
          </span>
        </InlineAlert>
      ) : (
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t('audit.activity.loadFailed')}
            <Button variant="outline" size="sm" onClick={() => activeQueries.forEach((q) => void q.refetch())}>{t('usersAccess.error.retry')}</Button>
          </span>
        </InlineAlert>
      )
    ) : state === 'empty' ? (
      <EmptyState
        className="rounded-2xl bg-background-secondary"
        title={noSchool ? t('audit.noSchool') : stillLooking ? t('audit.noneYet') : emptyMessage}
        action={stillLooking ? <Button variant="outline" size="sm" onClick={loadOlder}>{t('audit.showOlder')}</Button> : undefined}
      />
    ) : state === 'filtered' ? (
      <EmptyState
        className="rounded-2xl bg-background-secondary"
        title={t('audit.emptyFiltered')}
        action={<Button variant="outline" size="sm" onClick={url.clear}>{t('audit.toolbar.clear')}</Button>}
      />
    ) : undefined

  return (
    <div className="flex flex-col gap-3">
      <DataTable
        sheet={sheet}
        rows={mergedItems}
        groups={groups}
        url={url}
        sortOnDevice={false}
        state={state}
        stateView={stateView}
        foot={state ? undefined : t('audit.activity.shown', { count: mergedItems.length })}
        onEndReached={hasMore && !fetchingMore && !olderFailed ? loadOlder : undefined}
        loadingMoreLabel={fetchingMore ? t('audit.activity.reading') : undefined}
      />
      {olderFailed &&
        (staleCursor ? (
          <p className="m-0 text-xs text-text-secondary">
            {t('audit.staleCursor')}{' '}
            <Button variant="link" size="sm" className="h-auto px-0" onClick={restartAll}>{t('audit.startAgain')}</Button>
          </p>
        ) : (
          <p className="m-0 flex items-center gap-2 text-xs text-state-danger-fg">
            {t('audit.olderFailed')}
            <Button variant="link" size="sm" className="h-auto px-0" onClick={loadOlder}>{t('usersAccess.error.retry')}</Button>
          </p>
        ))}
    </div>
  )
}

export default function AuditTrailPage() {
  const { t } = useTranslation('settings')
  return (
    <SettingsFrame title={t('audit.activity.title')} lead={t('audit.activity.lead')}>
      <AuditTrailContent />
    </SettingsFrame>
  )
}
