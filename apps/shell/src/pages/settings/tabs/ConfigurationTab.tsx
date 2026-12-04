/**
 * A school's Profile tab: identity, location and contact, and the school day,
 * with one save bar.
 *
 * Server rules it follows (proposal §5):
 * - Only organization admins change the profile and its configuration
 *   (rule 7), so principals see it read-only.
 * - The school code never changes; the short name stays editable; the
 *   government school ID never changes once set (rule 8).
 * - While a school year is active, school days, start and end times, period
 *   length and calendar type are locked (rule 11). The lock is checked
 *   whenever a locked key is present, so only changed fields are sent, per
 *   endpoint.
 * - While `calendarHomes` is on, the school days live on the school year
 *   planner (SY-05) and this tab no longer shows them.
 */

import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { academicYearLabel, formatSchoolTime } from '@edforge/date-utils'
import { useCalendarFlag } from '@edforge/abac'
import { Field, InlineAlert, Input, LockedValue, Select } from '@edforge/ui'
import { tenantService, type SchoolRecord } from '@/services/tenant.service'
import { useAuthStore } from '@/stores/auth.store'
import { useLocaleDefaults } from '@/hooks/useLocaleDefaults'
import { useOrganizationHierarchy } from '@/hooks/useEducationOrgs'
import { useIsPabson } from '@/lib/settings/archetype'
import { orgLabelKeys } from '@/lib/settings/org-labels'
import { schoolTypesFor } from '@/lib/settings/archetype-options'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { SettingsCard, SettingsEyebrow, UnsavedChangesBar } from '@/components/settings/SettingsShared'
import { cn } from '@/lib/utils'
import {
  PERIOD_MAX,
  PERIOD_MIN,
  schoolDayPatch,
  schoolProfilePatch,
  validateDay,
  validateProfile,
  type DayForm,
  type ProfileForm,
} from '@/lib/settings/school-profile'

const SCHOOL_TYPES = ['elementary', 'middle', 'high', 'k12', 'charter', 'private', 'vocational', 'special_education'] as const
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

interface ConfigLike {
  schoolDays?: number[]
  startTime?: string
  endTime?: string
  periodDuration?: number
}

function profileOf(school: SchoolRecord): ProfileForm {
  const a = school.address
  return {
    name: school.name ?? '',
    shortName: school.shortName ?? '',
    schoolType: school.type ?? '',
    website: school.website ?? '',
    phone: school.phone ?? '',
    email: school.email ?? '',
    street1: a?.street1 ?? '',
    city: a?.city ?? '',
    state: a?.state ?? '',
    zipCode: a?.postalCode ?? '',
    wardNumber: a?.wardNumber ?? '',
    municipality: a?.municipality ?? '',
    district: a?.district ?? '',
    province: a?.province ?? '',
  }
}

interface ConfigurationTabProps {
  schoolId: string
  school: SchoolRecord
}

export default function ConfigurationTab({ schoolId, school }: ConfigurationTabProps) {
  const { t, i18n } = useTranslation('settings')
  const queryClient = useQueryClient()
  const localeDefaults = useLocaleDefaults()
  const isPabson = useIsPabson()
  const labels = orgLabelKeys(isPabson)
  const canEdit = useAuthStore((s) => s.user?.globalRole === 'TenantAdmin')
  const showSchoolDays = !useCalendarFlag('calendarHomes')
  const { data: hierarchy } = useOrganizationHierarchy()

  const { data: config, isLoading } = useQuery({
    queryKey: ['schoolConfiguration', schoolId],
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
  const { data: academicYears } = useQuery({
    queryKey: ['academicYears', schoolId],
    queryFn: () => tenantService.getAcademicYears(schoolId),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
  const years = (Array.isArray(academicYears) ? academicYears : []) as { status?: string; name?: string; startDate?: string; endDate?: string }[]
  const activeYear = years.find((y) => y.status === 'active')
  const dayLocked = !!activeYear

  const district = useMemo(() => {
    const id = school.localEducationAgencyId
    const find = (nodes: { id: string; name: string; children?: unknown[] }[] | undefined): string | null => {
      for (const n of nodes ?? []) {
        if (n.id === id) return n.name
        const inner = find(n.children as typeof nodes)
        if (inner) return inner
      }
      return null
    }
    return id ? find([...(hierarchy?.sea ? [hierarchy.sea] : []), ...(hierarchy?.educationServiceCenters ?? [])]) : null
  }, [school.localEducationAgencyId, hierarchy])

  const loadedProfile = useMemo(() => profileOf(school), [school])
  const defaultDays = localeDefaults.schoolDayIndices.join(',')
  const loadedDay = useMemo<DayForm>(() => {
    const c = (config ?? {}) as ConfigLike
    return {
      schoolDays: c.schoolDays?.length ? [...c.schoolDays].sort() : defaultDays.split(',').filter(Boolean).map(Number),
      startTime: c.startTime || '10:00',
      endTime: c.endTime || '16:00',
      periodDuration: c.periodDuration || 45,
    }
  }, [config, defaultDays])

  const [profile, setProfile] = useState(loadedProfile)
  const [day, setDay] = useState(loadedDay)
  useEffect(() => setProfile(loadedProfile), [loadedProfile])
  useEffect(() => setDay(loadedDay), [loadedDay])

  const rawAddress = school.rawAddress ?? null
  const country = (typeof rawAddress?.country === 'string' && rawAddress.country) || (isPabson ? 'NPL' : 'USA')
  const schoolPatch = schoolProfilePatch(loadedProfile, profile, rawAddress, isPabson ? 'NPL' : 'USA')
  const dayPatch = dayLocked ? {} : schoolDayPatch(loadedDay, day)
  const dirty = Object.keys(schoolPatch).length + Object.keys(dayPatch).length > 0
  const profileErrors = validateProfile(loadedProfile, profile, country)
  const dayErrors = dayLocked ? {} : validateDay(day)
  const hasErrors = Object.keys(profileErrors).length + Object.keys(dayErrors).length > 0
  // Errors show once a save was tried, then follow the typing.
  const [showErrors, setShowErrors] = useState(false)
  const errorOf = (key?: string) => (showErrors && key ? t(key) : undefined)

  const save = useMutation({
    mutationFn: async () => {
      if (Object.keys(schoolPatch).length) await tenantService.updateSchool(schoolId, schoolPatch)
      if (Object.keys(dayPatch).length) await tenantService.updateSchoolConfiguration(schoolId, dayPatch as never)
    },
    onSuccess: () => {
      setShowErrors(false)
      toast.success(t('schoolProfile.saved'))
    },
    onError: (err: unknown) => toast.error(serverErrorMessage(err, t)),
    // Either half may have landed before the other failed: reread both.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['school', schoolId] })
      void queryClient.invalidateQueries({ queryKey: ['schoolConfiguration', schoolId] })
      void queryClient.invalidateQueries({ queryKey: ['schools'] })
    },
  })
  const trySave = () => {
    if (hasErrors) {
      setShowErrors(true)
      toast.error(t('schoolProfile.validation.fixFirst'))
      return
    }
    save.mutate()
  }

  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl bg-[rgb(var(--background-secondary))]" aria-busy="true" />

  const set = (key: keyof ProfileForm) => (e: React.ChangeEvent<HTMLInputElement>) => setProfile((p) => ({ ...p, [key]: e.target.value }))
  const text = (key: keyof ProfileForm, label: string, opts: { full?: boolean; type?: string } = {}) => (
    <Field
      label={label}
      className={cn(opts.full && 'sm:col-span-2')}
      readOnly={!canEdit}
      optionalText={null}
      required={key === 'name' && canEdit}
      error={errorOf(profileErrors[key])}
    >
      <Input value={profile[key]} onChange={set(key)} disabled={!canEdit} type={opts.type} />
    </Field>
  )
  const lockedReason = t('schoolProfile.lockedByYear', { year: activeYear ? academicYearLabel(activeYear, school.calendarSystem) : '' })
  // "HH:mm" wall-clock times, read in UTC so no zone shifts them.
  const clock = (hhmm: string) => formatSchoolTime(`1970-01-01T${hhmm}:00Z`, { timeZone: 'UTC', language: i18n.language }) || hhmm

  return (
    <div className="flex flex-col gap-4.5">
      {!canEdit && <InlineAlert variant="info">{t('schoolProfile.readOnly')}</InlineAlert>}
      <SettingsCard label={t('schoolProfile.label')} bodyClassName="gap-6">
        <section className="flex flex-col gap-3">
          <SettingsEyebrow>{t('schoolProfile.identity')}</SettingsEyebrow>
          <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
            {text('name', t('schoolProfile.fields.name'))}
            {text('shortName', t('schoolProfile.fields.shortName'))}
            <LockedValue label={t('schoolProfile.fields.code')} value={school.code} reason={t('schoolProfile.codeFixed')} />
            {(isPabson || school.emisSchoolCode) && (
              <LockedValue
                label={t('schoolProfile.fields.governmentId')}
                value={school.emisSchoolCode || t('schoolProfile.notSet')}
                reason={t('schoolProfile.governmentIdFixed')}
              />
            )}
            <Field label={t('schoolProfile.fields.type')} readOnly={!canEdit} optionalText={null}>
              <Select
                value={profile.schoolType || null}
                disabled={!canEdit}
                onChange={(v) => v && setProfile((p) => ({ ...p, schoolType: v }))}
                options={schoolTypesFor(SCHOOL_TYPES, isPabson ? 'PABSON' : null, profile.schoolType).map((v) => ({ value: v, label: t(`schoolProfile.types.${v}`) }))}
              />
            </Field>
            {text('website', t('schoolProfile.fields.website'), { type: 'url' })}
            <div className="flex flex-col gap-1 sm:col-span-2">
              <span className="text-sm font-medium text-[rgb(var(--text-secondary))]">{t(labels.local)}</span>
              <span className="text-sm text-[rgb(var(--text-secondary))]">
                {district ?? t(labels.noLocal)}
                {canEdit && (
                  <>
                    {' · '}
                    <Link to="/settings/organization" className="font-semibold text-[rgb(var(--tint-ink))]">
                      {t('schoolProfile.changeInOrganization')}
                    </Link>
                  </>
                )}
              </span>
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3 border-t border-[rgb(var(--border-secondary))] pt-4">
          <SettingsEyebrow>{t('schoolProfile.location')}</SettingsEyebrow>
          <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
            {isPabson ? (
              <>
                {text('province', t('account.page.province'))}
                {text('district', t('account.page.district'))}
                {text('municipality', t('account.page.municipality'))}
                {text('wardNumber', t('account.page.ward'))}
                {text('street1', t('account.page.streetOrTole'), { full: true })}
              </>
            ) : (
              <>
                {text('street1', t('account.street'), { full: true })}
                {text('city', t('account.city'))}
                {text('state', t('account.page.stateOrRegion'))}
                {text('zipCode', t('account.postalCode'))}
              </>
            )}
            {text('phone', t('schoolProfile.fields.phone'), { type: 'tel' })}
            {text('email', t('schoolProfile.fields.email'), { type: 'email' })}
          </div>
        </section>

        <section className="flex flex-col gap-3 border-t border-[rgb(var(--border-secondary))] pt-4">
          <SettingsEyebrow>{t('schoolProfile.schoolDay')}</SettingsEyebrow>
          {dayLocked ? (
            <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
              {showSchoolDays && (
                <LockedValue
                  label={t('schoolProfile.fields.days')}
                  value={day.schoolDays.map((d) => t(`schoolProfile.days.${DAYS[d]}`)).join(', ')}
                  reason={lockedReason}
                />
              )}
              <LockedValue label={t('schoolProfile.fields.calendar')} value={t(`workspace.page.calendars.${school.calendarSystem === 'gregorian' ? 'gregorian' : 'bikram_sambat'}`)} reason={lockedReason} />
              <LockedValue label={t('schoolProfile.fields.start')} value={clock(day.startTime)} reason={lockedReason} />
              <LockedValue label={t('schoolProfile.fields.end')} value={clock(day.endTime)} reason={lockedReason} />
              <LockedValue label={t('schoolProfile.fields.period')} value={t('schoolProfile.minutes', { count: day.periodDuration })} reason={lockedReason} />
            </div>
          ) : (
            <>
              {showSchoolDays && (
                <>
                  <div role="group" aria-label={t('schoolProfile.fields.days')} className="flex flex-wrap gap-1.5">
                    {DAYS.map((name, index) => {
                      const on = day.schoolDays.includes(index)
                      return (
                        <button
                          key={name}
                          type="button"
                          aria-pressed={on}
                          disabled={!canEdit}
                          onClick={() =>
                            setDay((d) => ({ ...d, schoolDays: on ? d.schoolDays.filter((x) => x !== index) : [...d.schoolDays, index].sort() }))
                          }
                          className={cn(
                            'h-8 rounded-full border px-3 text-sm disabled:opacity-60',
                            on
                              ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]'
                              : 'border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))]',
                          )}
                        >
                          {t(`schoolProfile.days.${name}`)}
                        </button>
                      )
                    })}
                  </div>
                  {errorOf(dayErrors.schoolDays) && (
                    <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
                      {errorOf(dayErrors.schoolDays)}
                    </p>
                  )}
                </>
              )}
              <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-3">
                <Field label={t('schoolProfile.fields.start')} readOnly={!canEdit} optionalText={null}>
                  <Input type="time" value={day.startTime} disabled={!canEdit} onChange={(e) => setDay((d) => ({ ...d, startTime: e.target.value }))} />
                </Field>
                <Field label={t('schoolProfile.fields.end')} readOnly={!canEdit} optionalText={null} error={errorOf(dayErrors.endTime)}>
                  <Input type="time" value={day.endTime} disabled={!canEdit} onChange={(e) => setDay((d) => ({ ...d, endTime: e.target.value }))} />
                </Field>
                <Field label={t('schoolProfile.fields.periodMinutes')} readOnly={!canEdit} optionalText={null} error={errorOf(dayErrors.periodDuration)}>
                  <Input
                    type="number"
                    min={PERIOD_MIN}
                    max={PERIOD_MAX}
                    value={Number.isFinite(day.periodDuration) ? day.periodDuration : ''}
                    disabled={!canEdit}
                    onChange={(e) => setDay((d) => ({ ...d, periodDuration: e.target.value === '' ? Number.NaN : Number(e.target.value) }))}
                  />
                </Field>
              </div>
            </>
          )}
        </section>
      </SettingsCard>

      {canEdit && (
        <UnsavedChangesBar
          isDirty={dirty}
          onReset={() => {
            setProfile(loadedProfile)
            setDay(loadedDay)
            setShowErrors(false)
          }}
          onSave={trySave}
          isSaving={save.isPending}
        />
      )}
    </div>
  )
}
