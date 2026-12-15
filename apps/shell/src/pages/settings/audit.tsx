/**
 * Activity (/settings/audit): who changed people's access (People and access)
 * and what changed in a school's academic records (Academics), newest first
 * under school-day headings, with the filters kept in the URL and older
 * entries on "Show older". An organization admin reads every school; a
 * principal reads their own schools.
 */

import { useCallback, useMemo } from 'react'
import { Navigate, useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ShieldX } from 'lucide-react'
import { readApiError } from '@edforge/api-client/errors'
import { useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { useUserDisplayNames } from '@edforge/finance-services'
import { useTranslation } from '@edforge/i18n'
import { Button, DateInput, EmptyState, InlineAlert, PillSelect, SegmentedControl } from '@edforge/ui'
import { SettingsFrame } from '@/components/settings/SettingsShared'
import { AuditFeed } from '@/components/settings/audit/AuditFeed'
import { academicAuditItems, peopleAuditItems, type AuditItemContext } from '@/components/settings/audit/audit-items'
import { auditKeys, useAcademicAudit, usePeopleAudit, type AcademicAuditFilters, type PeopleAuditFilters } from '@/hooks/useAudit'
import { useRecordNames } from '@/hooks/useRecordNames'
import { academicRecordRefs, peopleRecordRefs } from '@/lib/audit-subjects'
import { dayRangeInstants, personFilter, type AuditSearch, type AuditTab } from '@/lib/audit-trail'
import { schoolsWithRole } from '@/lib/school-roles'
import { useShell } from '@/lib/shell-context'
import type { Translate } from '@/lib/users-access'
import { useAuthStore } from '@/stores/auth.store'

import { useState } from 'react'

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
  const [embeddedArea, setEmbeddedArea] = useState<AuditTab>('people')
  const tab: AuditTab = embedded ? embeddedArea : search.tab === 'academics' ? 'academics' : 'people'

  const setSearch = useCallback(
    (patch: Partial<AuditSearch>) => {
      if (embedded && 'tab' in patch) {
        setEmbeddedArea(patch.tab === 'academics' ? 'academics' : 'people')
        const { tab: _ignored, ...rest } = patch
        if (Object.keys(rest).length === 0) return
        void navigate({ to: '/settings/organization/access', search: ((prev: Record<string, unknown>) => ({ ...prev, ...rest, tab: 'activity' })) as never, replace: true })
        return
      }
      void navigate({
        to: embedded ? '/settings/organization/access' : '/settings/audit',
        search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch, ...(embedded ? { tab: 'activity' } : {}) })) as never,
        replace: true,
      })
    },
    [navigate, embedded],
  )

  const isTenantAdmin = user?.globalRole === 'TenantAdmin'
  const principalAt = useMemo(() => schoolsWithRole(user, 'Principal'), [user])
  const schools = useMemo(
    () => availableSchools.filter((s) => isTenantAdmin || principalAt.includes(s.id)).sort((a, b) => a.name.localeCompare(b.name)),
    [availableSchools, isTenantAdmin, principalAt],
  )
  const schoolName = useMemo(() => {
    const names = new Map(availableSchools.map((s) => [s.id, s.name]))
    return (schoolId: string) => names.get(schoolId)
  }, [availableSchools])

  // A principal must name a school, and the academic audit is always one school's.
  const needsSchool = tab === 'academics' || !isTenantAdmin
  const fallbackSchool = schools.find((s) => s.id === activeSchoolId)?.id ?? schools[0]?.id
  const schoolId = search.school && schools.some((s) => s.id === search.school) ? search.school : needsSchool ? fallbackSchool : undefined

  const rangeInverted = !!(search.from && search.to && search.from > search.to)
  const range = useMemo(() => dayRangeInstants({ from: search.from, to: search.to }, timeZone), [search.from, search.to, timeZone])
  const allowed = isTenantAdmin || principalAt.length > 0

  const peopleFilters = useMemo<PeopleAuditFilters>(
    () => ({ ...(schoolId && { schoolId }), ...personFilter(search.person), ...range }),
    [schoolId, search.person, range],
  )
  const academicFilters = useMemo<AcademicAuditFilters>(() => ({ schoolId: schoolId ?? '', ...range }), [schoolId, range])
  const people = usePeopleAudit(peopleFilters, allowed && tab === 'people' && !rangeInverted && (!needsSchool || !!schoolId))
  const academics = useAcademicAudit(academicFilters, allowed && tab === 'academics' && !rangeInverted && !!schoolId)

  const peopleEvents = useMemo(() => people.data?.pages.flatMap((p) => p.items) ?? [], [people.data])
  const academicEvents = useMemo(() => academics.data?.pages.flatMap((p) => p.items) ?? [], [academics.data])
  const userIds = useMemo(
    () =>
      tab === 'people'
        ? peopleEvents.flatMap((e) => [e.actor.kind === 'user' ? e.actor.userId : undefined, e.subject.userId])
        : academicEvents.map((e) => e.changedBy),
    [tab, peopleEvents, academicEvents],
  )
  const names = useUserDisplayNames(userIds)
  const recordRefs = useMemo(
    () => (tab === 'people' ? peopleRecordRefs(peopleEvents) : academicRecordRefs(academicEvents)),
    [tab, peopleEvents, academicEvents],
  )
  const recordName = useRecordNames(recordRefs)
  const ctx: AuditItemContext = useMemo(
    () => ({ t, language, timeZone, schoolName, nameOf: (userId: string) => names[userId], recordName }),
    [t, language, timeZone, schoolName, names, recordName],
  )

  if (!user) return <Navigate to="/login" />

  if (!allowed) {
    return (
      <SettingsFrame title={t('audit.activity.title')}>
        <EmptyState size="page" icon={<ShieldX className="h-6 w-6" aria-hidden="true" />} title={t('audit.activity.denied.title')} description={t('audit.activity.denied.body')} />
      </SettingsFrame>
    )
  }

  const selectedPerson = search.person?.startsWith('user:') ? search.person.slice('user:'.length) : undefined
  const personIds = [...new Set([...(selectedPerson ? [selectedPerson] : []), ...peopleEvents.flatMap((e) => (e.subject.userId ? [e.subject.userId] : []))])]
  const personOptions = personIds
    .map((id) => ({ value: `user:${id}`, label: names[id] ?? t('audit.toolbar.unnamed') }))
    .sort((a, b) => a.label.localeCompare(b.label))
  const filtered = !!(search.person || search.from || search.to || (schoolId && !needsSchool))
  const clearFilters = () => setSearch({ person: undefined, from: undefined, to: undefined, school: needsSchool ? search.school : undefined })
  const areaLabel = { people: t('audit.activity.areas.people'), academics: t('audit.activity.areas.academics') }
  const feedContext = { t, language, today, timeZone }
  const restart = (key: readonly unknown[]) => () => void queryClient.resetQueries({ queryKey: key })

  const peopleRefusal = (err: unknown) => (readApiError(err).code === 'PEOPLE_AUDIT_FORBIDDEN' ? t('audit.activity.peopleForbidden') : null)
  const academicRefusal = (err: unknown) => {
    const { code, status } = readApiError(err)
    if (code === 'ACADEMIC_AUDIT_SCHOOL_ONLY' || (status === 403 && !code)) return t('audit.academics.forbidden')
    if (code === 'AUDIT_QUERY_INVALID') return t('audit.rangeInverted')
    return null
  }

  const content = (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            value={tab}
            onChange={(v) => setSearch({ tab: v === 'academics' ? 'academics' : undefined, person: undefined })}
            aria-label={t('audit.activity.area')}
            tabs={[
              { id: 'people', label: areaLabel.people },
              { id: 'academics', label: areaLabel.academics },
            ]}
          />
          <PillSelect
            label={t('audit.toolbar.school')}
            value={schoolId ?? ''}
            active={!!schoolId && !needsSchool}
            hue="teal"
            options={[...(needsSchool ? [] : [{ value: '', label: t('audit.toolbar.allSchools') }]), ...schools.map((s) => ({ value: s.id, label: s.name }))]}
            onChange={(v) => setSearch({ school: v || undefined, person: undefined })}
          />
          {tab === 'people' && (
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
        {tab === 'people' && schoolId && <p className="px-1 text-xs text-[rgb(var(--text-tertiary))]">{t('audit.people.schoolNote')}</p>}
      </div>

      {rangeInverted ? (
        <InlineAlert variant="warning">{t('audit.rangeInverted')}</InlineAlert>
      ) : !schoolId && needsSchool ? (
        <EmptyState className="rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)]" title={t('audit.noSchool')} />
      ) : tab === 'people' ? (
        <AuditFeed
          label={areaLabel.people}
          query={people}
          items={peopleAuditItems(peopleEvents, ctx)}
          refusalOf={peopleRefusal}
          empty={filtered ? t('audit.emptyFiltered') : t('audit.people.empty')}
          onRestart={restart(auditKeys.people(peopleFilters))}
          onClearFilters={clearFilters}
          {...feedContext}
        />
      ) : (
        <AuditFeed
          label={areaLabel.academics}
          query={academics}
          items={academicAuditItems(academicEvents, ctx)}
          refusalOf={academicRefusal}
          empty={filtered ? t('audit.emptyFiltered') : t('audit.academics.empty')}
          onRestart={restart(auditKeys.academics(academicFilters))}
          onClearFilters={clearFilters}
          {...feedContext}
        />
      )}
    </>
  )

  if (embedded) return <div className="flex flex-col gap-5">{content}</div>
  return (
    <SettingsFrame title={t('audit.activity.title')} lead={t('audit.activity.lead')}>
      {content}
    </SettingsFrame>
  )
}

export default function AuditTrailPage() {
  return <AuditTrailContent />
}
