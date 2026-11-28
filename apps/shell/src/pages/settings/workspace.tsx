/**
 * Workspace (/settings/workspace): the organization's regional settings, for
 * every school. Schools can't change them (DR-003).
 *
 * - Locked section: currency, time zone, calendar and week. They lock for
 *   every school, for good, once a school year opens; only EdForge support
 *   can unlock them. The lock date isn't stored yet (BA3): the lock line
 *   says "Waiting on the backend" for it, and holders whose name is only an
 *   ID are left out.
 * - Changeable section: language (English or Nepali), date order, clock,
 *   second calendar, number grouping.
 * - Fixed lists for currency, time zone and locale: the server accepts any
 *   string (BA7).
 * - The organization name is read-only, with no logo or colour editor (N5).
 *   The tier stays off screen.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { usePermissionCheck } from '@edforge/abac'
import { normalizePlatformLanguage, useTranslation, type SupportedLanguage } from '@edforge/i18n'
import { Button, InlineAlert, LockedValue, SegmentedControl, Select } from '@edforge/ui'
import { formatSchoolDate, schoolToday, useSchoolDate, academicYearLabel } from '@edforge/date-utils'
import { readApiError } from '@edforge/api-client/errors'
import type { FieldLockViolation, WorkspaceLockHolder, WorkspaceSettings } from '@edforge/types'
import { useAuthStore } from '@/stores/auth.store'
import { useAppStore } from '@/stores/app.store'
import { useShell, useTenant } from '@/lib/shell-context'
import { useFieldLockState, type FieldLockState } from '@/hooks/useFieldLockState'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { LanguagePicker } from '@/components/settings/LanguagePicker'
import { ReceiptPreview } from '@/components/settings/ReceiptPreview'
import { sampleAmount } from '@/lib/settings/sample-amount'
import { countedSchools } from '@/lib/settings/school-count'
import { SettingsCard, SettingsEyebrow, SettingsFrame, SettingsLine, SettingsRow, SettingsSkeleton, SettingsSplit, UnsavedChangesBar, WaitingOnBackend } from '@/components/settings/SettingsShared'
import { tenantService } from '@/services/tenant.service'
import { constrainOptionsByArchetype } from './archetype-options'

type Regional = WorkspaceSettings['regional']

const TIMEZONES = [
  { value: 'Asia/Kathmandu', offset: 'UTC+05:45' },
  { value: 'Asia/Kolkata', offset: 'UTC+05:30' },
  { value: 'UTC', offset: 'UTC+00:00' },
  { value: 'Europe/London', offset: 'UTC+00:00/+01:00' },
  { value: 'Europe/Paris', offset: 'UTC+01:00/+02:00' },
  { value: 'Asia/Tokyo', offset: 'UTC+09:00' },
  { value: 'Australia/Sydney', offset: 'UTC+10:00/+11:00' },
  { value: 'America/New_York', offset: 'UTC−05:00/−04:00' },
  { value: 'America/Chicago', offset: 'UTC−06:00/−05:00' },
  { value: 'America/Denver', offset: 'UTC−07:00/−06:00' },
  { value: 'America/Los_Angeles', offset: 'UTC−08:00/−07:00' },
  { value: 'America/Anchorage', offset: 'UTC−09:00/−08:00' },
  { value: 'Pacific/Honolulu', offset: 'UTC−10:00' },
] as const
const CURRENCIES = ['NPR', 'INR', 'USD', 'EUR', 'GBP'] as const
const CALENDARS = ['bikram_sambat', 'gregorian'] as const
const WEEK_STARTS = ['sunday', 'monday'] as const
const DATE_ORDERS = ['DD/MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY'] as const
/** Two languages ship; each is stored as the workspace locale. */
const LOCALE_OF: Record<SupportedLanguage, string> = { en: 'en-US', ne: 'ne-NP' }


/** A holder named only by an ID is left out until the lock record names it (BA3). */
const looksLikeId = (name: string) => /^[0-9a-f-]{16,}$/i.test(name.trim()) || name.trim() === ''
/** A year code ("S2-092344") or id instead of a name: the year is left out, the school stays (owner walk). */
const looksLikeYearCode = (name: string) => looksLikeId(name) || /^[a-z]{0,3}\d*[-_]\d{5,}$/i.test(name.trim())
const holderText = (h: WorkspaceLockHolder) => {
  const year = looksLikeYearCode(h.yearName) ? '' : academicYearLabel({ name: h.yearName })
  return year ? `${h.schoolName} · ${year}` : h.schoolName
}


/** Only what changed: the server checks a locked key whenever it is present. */
function workspacePatch(before: WorkspaceSettings, after: WorkspaceSettings): Partial<WorkspaceSettings> {
  const regional: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(after.regional)) {
    if (value !== (before.regional as Record<string, unknown>)[key]) regional[key] = value
  }
  return Object.keys(regional).length ? { regional: regional as Regional } : {}
}

function LockedRow({ title, description, value, lock }: { title: string; description: string; value: string; lock: FieldLockState }) {
  const { t } = useTranslation('settings')
  return (
    <LockedValue
      label={title}
      value={value}
      reason={lock.class === 'immutable' ? t('workspace.page.immutable') : description}
      className="border-t border-[rgb(var(--border-secondary))] py-3 first:border-t-0 first:pt-1"
    />
  )
}

export default function WorkspaceSettingsPage() {
  const { t, i18n } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const checkPermission = usePermissionCheck()
  const queryClient = useQueryClient()
  const { tenantName, archetype, country, createdAt } = useTenant()
  const { availableSchools, schoolsLoadFailed } = useShell()
  const { format } = useSchoolDate()

  const locks = {
    defaultCurrency: useFieldLockState('regional.defaultCurrency'),
    defaultTimezone: useFieldLockState('regional.defaultTimezone'),
    defaultCalendarSystem: useFieldLockState('regional.defaultCalendarSystem'),
    defaultWeekStartsOn: useFieldLockState('regional.defaultWeekStartsOn'),
  }

  const [form, setForm] = useState<WorkspaceSettings | null>(null)
  // What the server holds. State, so a save clears the bar at once; the ref
  // lets the refetch effect see it without re-running.
  const [saved, setSavedState] = useState<WorkspaceSettings | null>(null)
  const savedRef = useRef<WorkspaceSettings | null>(null)
  const setSaved = (next: WorkspaceSettings | null) => {
    savedRef.current = next
    setSavedState(next)
  }
  const isAdmin = user?.globalRole === 'TenantAdmin'

  const query = useQuery<WorkspaceSettings>({
    queryKey: ['workspaceSettings', user?.tenantId],
    queryFn: () => tenantService.getWorkspaceSettings(user!.tenantId),
    enabled: !!user?.tenantId && isAdmin,
    staleTime: 5 * 60 * 1000,
  })

  useEffect(() => {
    if (!query.data) return
    const fresh = query.data
    // Take the server's values unless the person has edits in progress.
    setForm((prev) => {
      const before = savedRef.current
      const editing = !!prev && !!before && Object.keys(workspacePatch(before, prev).regional ?? {}).length > 0
      return editing ? prev : fresh
    })
    setSaved(fresh)
  }, [query.data])

  const save = useMutation({
    mutationFn: (patch: Partial<WorkspaceSettings>) => tenantService.updateWorkspaceSettings(user!.tenantId, patch),
    onSuccess: (_data, sent) => {
      const before = savedRef.current
      if (before) setSaved({ ...before, regional: { ...before.regional, ...(sent.regional ?? {}) } })
      void queryClient.invalidateQueries({ queryKey: ['workspaceSettings', user?.tenantId] })
      toast.success(t('workspace.page.saved'))
    },
    onError: (err: unknown) => {
      // A lock refusal names each field ({details: {violations}}); say which, in words, never the server's.
      const details = readApiError(err).payload.details as { violations?: FieldLockViolation[] } | undefined
      if (details?.violations?.length) {
        for (const v of details.violations) {
          const key = v.field.replace(/^regional\./, '')
          toast.error(t('workspace.page.lockToast', { field: t(`workspace.page.fields.${key}`, { defaultValue: key }), reason: t(`workspace.page.lockReason.${v.class}`) }))
        }
        return
      }
      toast.error(serverErrorMessage(err, t))
    },
  })

  const patch = useMemo(() => (form && saved ? workspacePatch(saved, form) : {}), [form, saved])
  const changes = Object.keys(patch.regional ?? {}).length

  if (!user) return <Navigate to="/login" />
  if (!checkPermission({ action: 'view', resource: 'settings:tenant', schoolId: activeSchoolId ?? undefined }) || user.globalRole !== 'TenantAdmin') {
    return (
      <SettingsFrame title={t('workspace.page.title')}>
        <InlineAlert variant="info">{t('workspace.page.adminsOnly')}</InlineAlert>
      </SettingsFrame>
    )
  }
  if (query.isLoading) return <SettingsSkeleton rows={6} className="mx-auto max-w-6xl px-7 py-6" />
  if (query.isError || !form) {
    return (
      <SettingsFrame title={t('workspace.page.title')}>
        <SettingsCard title={t('workspace.error.loadTitle')} description={serverErrorMessage(query.error, t)}>
          <Button variant="outline" className="self-start" onClick={() => void query.refetch()}>
            {t('common.retry')}
          </Button>
        </SettingsCard>
      </SettingsFrame>
    )
  }

  const regional = form.regional
  const set = <K extends keyof Regional>(key: K, value: Regional[K]) => setForm((prev) => (prev ? { ...prev, regional: { ...prev.regional, [key]: value } } : prev))
  const schoolCount = countedSchools(availableSchools, schoolsLoadFailed)
  const holders = (form.lockHolders ?? []).filter((h: WorkspaceLockHolder) => !looksLikeId(h.schoolName))
  const language = normalizePlatformLanguage(regional.defaultLocale)
  const today = schoolToday(regional.defaultTimezone)
  const sampleDate = formatSchoolDate(today, 'numeric', {
    calendar: regional.defaultCalendarSystem,
    dateFormat: regional.defaultDateFormat,
    timeZone: regional.defaultTimezone,
    language: i18n.language,
    secondary: regional.defaultCalendarSystem === 'bikram_sambat' && regional.enableDualDateDisplay,
  })

  const tz = constrainOptionsByArchetype(
    TIMEZONES.map((z) => ({ value: z.value, label: `${z.value} (${z.offset})` })),
    'timezone',
    { archetype, country, current: regional.defaultTimezone },
  )
  const currencies = constrainOptionsByArchetype(
    CURRENCIES.map((c) => ({ value: c, label: t(`workspace.page.currencies.${c}`) })),
    'currency',
    { archetype, country, current: regional.defaultCurrency },
  )

  const lockedSection = (
    <section className="flex flex-col gap-3">
      <SettingsEyebrow>{form.isLocked ? t('workspace.page.lockedSince') : t('workspace.page.locksWhen')}</SettingsEyebrow>
      {form.isLocked ? (
        <div className="flex flex-col">
          <LockedRow
            title={t('workspace.page.fields.defaultCurrency')}
            description={t('workspace.page.why.currency')}
            value={t(`workspace.page.currencies.${regional.defaultCurrency}`, { defaultValue: regional.defaultCurrency })}
            lock={locks.defaultCurrency}
          />
          <LockedRow
            title={t('workspace.page.fields.defaultTimezone')}
            description={t('workspace.page.why.timezone')}
            value={tz.find((o) => o.value === regional.defaultTimezone)?.label ?? regional.defaultTimezone}
            lock={locks.defaultTimezone}
          />
          <LockedRow
            title={t('workspace.page.fields.defaultCalendarSystem')}
            description={t('workspace.page.why.calendar')}
            value={t(`workspace.page.calendars.${regional.defaultCalendarSystem}`)}
            lock={locks.defaultCalendarSystem}
          />
          <LockedRow
            title={t('workspace.page.fields.defaultWeekStartsOn')}
            description={t('workspace.page.why.week')}
            value={t(`workspace.page.weeks.${regional.defaultWeekStartsOn}`)}
            lock={locks.defaultWeekStartsOn}
          />
        </div>
      ) : (
        <div>
          <SettingsRow
            title={t('workspace.page.fields.defaultCurrency')}
            description={t('workspace.page.why.currency')}
            action={<Select aria-label={t('workspace.page.fields.defaultCurrency')} buttonClassName="min-w-56" value={regional.defaultCurrency} onChange={(v) => v && set('defaultCurrency', v)} options={currencies} />}
          />
          <SettingsRow
            title={t('workspace.page.fields.defaultTimezone')}
            description={t('workspace.page.why.timezone')}
            action={<Select aria-label={t('workspace.page.fields.defaultTimezone')} buttonClassName="min-w-56" value={regional.defaultTimezone} onChange={(v) => v && set('defaultTimezone', v)} options={tz} />}
          />
          <SettingsRow
            title={t('workspace.page.fields.defaultCalendarSystem')}
            description={t('workspace.page.why.calendar')}
            action={
              <SegmentedControl
                aria-label={t('workspace.page.fields.defaultCalendarSystem')}
                value={regional.defaultCalendarSystem}
                onChange={(v) => set('defaultCalendarSystem', v as Regional['defaultCalendarSystem'])}
                tabs={CALENDARS.map((c) => ({ id: c, label: t(`workspace.page.calendars.${c}`) }))}
              />
            }
          />
          <SettingsRow
            title={t('workspace.page.fields.defaultWeekStartsOn')}
            description={t('workspace.page.why.week')}
            action={
              <SegmentedControl
                aria-label={t('workspace.page.fields.defaultWeekStartsOn')}
                value={regional.defaultWeekStartsOn}
                onChange={(v) => set('defaultWeekStartsOn', v as Regional['defaultWeekStartsOn'])}
                tabs={WEEK_STARTS.map((w) => ({ id: w, label: t(`workspace.page.weeks.${w}`) }))}
              />
            }
          />
        </div>
      )}
    </section>
  )

  return (
    <SettingsFrame
      title={t('workspace.page.title')}
      lead={schoolCount === null ? t('workspace.page.leadUnknown', { org: tenantName ?? '' }) : t('workspace.page.lead', { count: schoolCount, org: tenantName ?? '' })}
    >
      <InlineAlert variant={form.isLocked ? 'info' : 'warning'} title={form.isLocked ? t('workspace.page.lockedTitle') : t('workspace.page.unlockedTitle')}>
        {form.isLocked ? t('workspace.page.lockLine') : t('workspace.page.unlockedLine')}
        {form.isLocked && holders.length > 0 && (
          <span className="mt-1 block">{t('workspace.page.heldBy', { list: holders.map(holderText).join(', ') })}</span>
        )}
        {form.isLocked && (
          <span className="mt-1 flex flex-wrap items-center gap-2">
            {t('workspace.page.lockDate')}
            <WaitingOnBackend item="BA3" />
          </span>
        )}
      </InlineAlert>

      <SettingsSplit
        rail={
          <>
            <SettingsCard as="aside" title={tenantName ?? t('workspace.page.orgFallback')} description={t('workspace.page.identitySub')}>
              <div className="flex flex-col gap-2">
                <SettingsLine label={t('workspace.page.governingBody')}>
                  {t(archetype === 'PABSON' ? 'workspace.page.bodies.PABSON' : 'workspace.page.bodies.GENERIC')}
                </SettingsLine>
                {country && <SettingsLine label={t('workspace.page.country')}>{t(`workspace.page.countries.${country}`, { defaultValue: country })}</SettingsLine>}
                {createdAt && <SettingsLine label={t('workspace.page.since')}>{format(createdAt, 'long')}</SettingsLine>}
              </div>
              <p className="m-0 text-xs text-[rgb(var(--text-tertiary))]">{t('workspace.page.nameFixed')}</p>
            </SettingsCard>
            <SettingsCard as="aside" title={t('workspace.page.seeIt')} description={t('workspace.page.seeItSub')}>
              <ReceiptPreview
                name={tenantName ?? t('workspace.page.orgFallback')}
                amount={sampleAmount(regional.defaultCurrency, regional.defaultNumberFormat, i18n.language)}
                date={sampleDate}
              />
            </SettingsCard>
          </>
        }
      >
        <SettingsCard title={t('workspace.page.regionalTitle')} description={t('workspace.page.regionalSub')} bodyClassName="gap-6">
          {lockedSection}
          <section className="flex flex-col gap-3 border-t border-[rgb(var(--border-secondary))] pt-4">
            <SettingsEyebrow>{t('workspace.page.canChange')}</SettingsEyebrow>
            <div>
              <SettingsRow
                title={t('workspace.page.fields.defaultLocale')}
                description={t('workspace.page.startsWith')}
                action={<LanguagePicker label={t('workspace.page.fields.defaultLocale')} value={language} onChange={(l) => set('defaultLocale', LOCALE_OF[l])} />}
              />
              <SettingsRow
                title={t('workspace.page.fields.defaultDateFormat')}
                description={t('workspace.page.startsWith')}
                action={
                  <SegmentedControl
                    aria-label={t('workspace.page.fields.defaultDateFormat')}
                    value={regional.defaultDateFormat}
                    onChange={(v) => set('defaultDateFormat', v as Regional['defaultDateFormat'])}
                    tabs={DATE_ORDERS.map((d) => ({ id: d, label: d }))}
                  />
                }
              />
              <SettingsRow
                title={t('workspace.page.fields.defaultTimeFormat')}
                description={t('workspace.page.startsWith')}
                action={
                  <SegmentedControl
                    aria-label={t('workspace.page.fields.defaultTimeFormat')}
                    value={regional.defaultTimeFormat}
                    onChange={(v) => set('defaultTimeFormat', v as Regional['defaultTimeFormat'])}
                    tabs={(['24h', '12h'] as const).map((c) => ({ id: c, label: t(`preferences.page.clocks.${c}`) }))}
                  />
                }
              />
              {regional.defaultCalendarSystem === 'bikram_sambat' && (
                <SettingsRow
                  title={t('workspace.page.fields.enableDualDateDisplay')}
                  description={t('workspace.page.secondCalendarSub')}
                  action={
                    <SegmentedControl
                      aria-label={t('workspace.page.fields.enableDualDateDisplay')}
                      value={regional.enableDualDateDisplay ? 'on' : 'off'}
                      onChange={(v) => set('enableDualDateDisplay', v === 'on')}
                      tabs={[
                        { id: 'on', label: t('workspace.page.dual.on') },
                        { id: 'off', label: t('workspace.page.dual.off') },
                      ]}
                    />
                  }
                />
              )}
              <SettingsRow
                title={t('workspace.page.fields.defaultNumberFormat')}
                description={t('workspace.page.groupingSub')}
                action={
                  <SegmentedControl
                    aria-label={t('workspace.page.fields.defaultNumberFormat')}
                    value={regional.defaultNumberFormat}
                    onChange={(v) => set('defaultNumberFormat', v as Regional['defaultNumberFormat'])}
                    tabs={[
                      { id: 'south_asian', label: '1,25,000' },
                      { id: 'international', label: '125,000' },
                    ]}
                  />
                }
              />
            </div>
          </section>
        </SettingsCard>
      </SettingsSplit>

      <UnsavedChangesBar
        isDirty={changes > 0}
        onReset={() => saved && setForm(saved)}
        onSave={() => changes > 0 && save.mutate(patch)}
        isSaving={save.isPending}
        message={schoolCount === null ? t('workspace.page.changesUnknown', { count: changes }) : t('workspace.page.changes', { count: changes, schools: schoolCount })}
        saveLabel={schoolCount === null ? t('workspace.page.saveAllUnknown') : t('workspace.page.saveAll', { count: schoolCount })}
      />
    </SettingsFrame>
  )
}
