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
import { Button, DateInput, EmptyState, InlineAlert, PillSelect } from '@edforge/ui'
import { SettingsFrame } from '@/components/settings/SettingsShared'
import { AuditFeed, type AuditQuery } from '@/components/settings/audit/AuditFeed'
import { academicAuditItems, financeAuditItems, peopleAuditItems, type AuditItemContext } from '@/components/settings/audit/audit-items'
import {
  auditKeys,
  useAcademicAudit,
  useFinanceAudit,
  usePeopleAudit,
  type AcademicAuditFilters,
  type FinanceAuditFilters,
  type PeopleAuditFilters,
} from '@/hooks/useAudit'
import { useRecordNames } from '@/hooks/useRecordNames'
import { academicRecordRefs, peopleRecordRefs } from '@/lib/audit-subjects'
import { dayRangeInstants, mergeAuditEntries, personFilter, type AuditArea, type AuditSearch } from '@/lib/audit-trail'
import { schoolsWithRole } from '@/lib/school-roles'
import { useShell } from '@/lib/shell-context'
import type { Translate } from '@/lib/users-access'
import { useAuthStore } from '@/stores/auth.store'

const CLASS_ACTIVITY_ACTION = /^(SECTION_|SCHOOL_ATTENDANCE_|GRADE_)/

export function AuditTrailContent({ embedded = false }: { embedded?: boolean }) {
  const { t: translate, i18n } = useTranslation('settings')
  const t: Translate = useCallback((key, values) => translate(key, values), [translate])
  const language = i18n.language ?? 'en'
  const user = useAuthStore((s) => s.user)
  const { availableSchools, activeSchoolId } = useShell()
  const { today, calendar } = useSchoolDate()
  const timeZone = useSchoolSettings()?.timezone
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const search = useSearch({ strict: false }) as AuditSearch

  const area: AuditArea = search.area ?? (search.tab === 'academics' ? 'academics' : 'all')

  const setSearch = useCallback(
    (patch: Partial<AuditSearch>) =>
      void navigate({
        to: embedded ? '/settings/organization/access' : '/settings/audit',
        search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never,
        replace: true,
      }),
    [navigate, embedded],
  )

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
  const myClasses = isTeacher && !!search.myClasses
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

  const rangeInverted = !!(search.from && search.to && search.from > search.to)
  const range = useMemo(() => dayRangeInstants({ from: search.from, to: search.to }, timeZone), [search.from, search.to, timeZone])

  const wantPeople = !myClasses && (area === 'all' || area === 'people' || area === 'signins')
  const wantAcademics = (area === 'all' || area === 'academics') && !!academicSchoolId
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

  const people = usePeopleAudit(peopleFilters, !!user && wantPeople && !rangeInverted)
  const academics = useAcademicAudit(academicFilters, !!user && wantAcademics && !rangeInverted)
  const finance = useFinanceAudit(financeFilters, !!user && wantFinance && !rangeInverted)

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
  const names = useUserDisplayNames(userIds)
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

  const filtered = !!(area !== 'all' || search.person || search.from || search.to || (isTenantAdmin && schoolId) || myClasses)
  const clearFilters = () =>
    setSearch({
      area: undefined,
      tab: undefined,
      person: undefined,
      from: undefined,
      to: undefined,
      school: isTenantAdmin ? undefined : search.school,
      myClasses: undefined,
    })

  const areaOptions = [
    { value: 'all', label: t('audit.activity.areas.all') },
    { value: 'people', label: t('audit.activity.areas.people') },
    { value: 'academics', label: t('audit.activity.areas.academics') },
    ...(canReadFinance ? [{ value: 'finance', label: t('audit.activity.areas.finance') }] : []),
    { value: 'signins', label: t('audit.activity.areas.signins') },
  ]

  const activeQueries: AuditQuery[] = [
    ...(wantPeople ? [people] : []),
    ...(wantAcademics ? [academics] : []),
    ...(wantFinance ? [finance] : []),
  ]

  const refusalOf = (err: unknown) => {
    const { code, status } = readApiError(err)
    if (code === 'PEOPLE_AUDIT_FORBIDDEN') return t('audit.activity.peopleForbidden')
    if (code === 'ACADEMIC_AUDIT_SCHOOL_ONLY' || (status === 403 && !code)) return t('audit.academics.forbidden')
    if (code === 'AUDIT_QUERY_INVALID') return t('audit.rangeInverted')
    return null
  }

  const restartAll = () => {
    if (wantPeople) void queryClient.resetQueries({ queryKey: auditKeys.people(peopleFilters) })
    if (wantAcademics) void queryClient.resetQueries({ queryKey: auditKeys.academics(academicFilters) })
    if (wantFinance) void queryClient.resetQueries({ queryKey: auditKeys.finance(financeFilters) })
  }

  const emptyMessage = filtered
    ? t('audit.emptyFiltered')
    : myClasses
      ? t('audit.activity.myClassesEmpty')
      : isMineOnly
        ? t('audit.activity.myActivityEmpty')
        : t('audit.activity.empty')

  const feedLabel = isMineOnly ? (myClasses ? t('audit.activity.myClasses') : t('audit.activity.myActivity')) : t('audit.activity.title')

  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          {isTeacher && (
            <Button
              type="button"
              variant={myClasses ? 'primary' : 'outline'}
              size="sm"
              aria-pressed={myClasses}
              onClick={() => setSearch({ myClasses: myClasses ? undefined : true })}
            >
              {t('audit.activity.myClasses')}
            </Button>
          )}
          <PillSelect
            label={t('audit.activity.area')}
            value={area}
            active={area !== 'all'}
            hue="teal"
            options={areaOptions}
            onChange={(v) => setSearch({ area: v === 'all' ? undefined : (v as AuditArea), tab: undefined })}
          />
          {!isMineOnly && schools.length > 0 && (
            <PillSelect
              label={t('audit.toolbar.school')}
              value={schoolId ?? ''}
              active={!!schoolId && isTenantAdmin}
              hue="teal"
              options={[...(isTenantAdmin ? [{ value: '', label: t('audit.toolbar.allSchools') }] : []), ...schools.map((s) => ({ value: s.id, label: s.name }))]}
              onChange={(v) => setSearch({ school: v || undefined, person: undefined })}
            />
          )}
          {!isMineOnly && (
            <PillSelect
              label={t('audit.toolbar.person')}
              value={search.person ?? ''}
              active={!!search.person}
              hue="teal"
              options={[{ value: '', label: t('audit.toolbar.everyone') }, ...personOptions]}
              onChange={(v) => setSearch({ person: v || undefined })}
            />
          )}
          <DateInput
            compact
            label={t('audit.toolbar.from')}
            placeholder={t('audit.toolbar.anyDay')}
            value={search.from ?? ''}
            max={search.to ?? today}
            today={today}
            calendarSystem={calendar}
            onChange={(d) => setSearch({ from: d || undefined })}
            className="w-56"
          />
          <DateInput
            compact
            label={t('audit.toolbar.to')}
            placeholder={t('audit.toolbar.anyDay')}
            value={search.to ?? ''}
            max={today}
            today={today}
            calendarSystem={calendar}
            onChange={(d) => setSearch({ to: d || undefined })}
            className="w-56"
          />
          {filtered && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              {t('audit.toolbar.clear')}
            </Button>
          )}
        </div>
        {isMineOnly && (
          <p className="px-1 text-xs text-[rgb(var(--text-tertiary))]">{myClasses ? t('audit.activity.myClasses') : t('audit.activity.myActivity')}</p>
        )}
      </div>

      {rangeInverted ? (
        <InlineAlert variant="warning">{t('audit.rangeInverted')}</InlineAlert>
      ) : area === 'academics' && !academicSchoolId ? (
        <EmptyState className="rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)]" title={t('audit.noSchool')} />
      ) : (
        <AuditFeed
          label={feedLabel}
          queries={activeQueries}
          items={mergedItems}
          refusalOf={refusalOf}
          empty={emptyMessage}
          onRestart={restartAll}
          onClearFilters={clearFilters}
          t={t}
          language={language}
          today={today}
          timeZone={timeZone}
        />
      )}
    </>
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
