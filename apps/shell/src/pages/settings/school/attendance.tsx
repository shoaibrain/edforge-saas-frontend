/**
 * Attendance rules (`/settings/school/attendance`): how the header's school
 * takes attendance. Moved from the school page's Attendance tab (SS18).
 *
 *   - daily_presence        one mark a day; other classes see it locked
 *   - per_section_granular  each class marks; the day rolls up by a threshold
 *
 * Read: GET /academics/attendance/policy?schoolId= (the resolver, which also
 * says where the value came from via `modeSource`).
 * Write: PATCH /schools/{id}/configuration { attendancePolicy } — organization
 * admins only on the server, so the change is offered to them only.
 *
 * The threshold is read-only for now: a per-school threshold is a future
 * add; today it shows the resolved default.
 */

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { CalendarCheck, LayoutGrid, type LucideIcon } from 'lucide-react'
import { RadioGroup } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { AttendancePolicy } from '@aibrains/shared-types'
import { useSchoolAttendancePolicy, useUpdateSchoolAttendancePolicy } from '@/hooks/useAttendancePolicy'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { cn } from '@/lib/utils'
import { SettingsCard, SettingsRow, UnsavedChangesBar } from '@/components/settings/SettingsShared'
import { StaffAttendanceSetting } from '@/components/settings/StaffAttendanceSetting'
import { SchoolPageFrame, useSchoolPage } from './useSchoolPage'
import { useBack } from '../phone/shared'

const MODES: readonly AttendancePolicy[] = ['daily_presence', 'per_section_granular']

const MODE_TILE: Record<AttendancePolicy, { icon: LucideIcon; tone: string }> = {
  daily_presence: { icon: CalendarCheck, tone: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' },
  per_section_granular: { icon: LayoutGrid, tone: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' },
}

export default function SchoolAttendancePage() {
  const { t } = useTranslation('settings')
  const page = useSchoolPage()
  // A phone gets the pushed screen with its title and "‹ Your school", as the school's other pages (S13-13); wider widths are unchanged.
  const back = useBack(t('schoolPages.title'), '/settings/school')
  return (
    <SchoolPageFrame page={page} title={t('schoolPages.attendance.title')} lead={t('schoolPages.attendance.lead')} back={back}>
      {(_school, schoolId) => <AttendanceRules key={schoolId} schoolId={schoolId} isAdmin={page.isAdmin} />}
    </SchoolPageFrame>
  )
}

/** A coloured tile with the mode's glyph, always shown beside the mode's name. */
function ModeTile({ mode }: { mode: AttendancePolicy }) {
  const { icon: Icon, tone } = MODE_TILE[mode]
  return (
    <span data-testid="attendance-mode-tile" className={cn('inline-flex h-9 w-9 flex-none items-center justify-center rounded-xl', tone)}>
      <Icon className="h-4.5 w-4.5" aria-hidden="true" />
    </span>
  )
}

function AttendanceRules({ schoolId, isAdmin }: { schoolId: string; isAdmin: boolean }) {
  const { t } = useTranslation('settings')
  const { data: policy, isLoading } = useSchoolAttendancePolicy(schoolId)
  const updateMutation = useUpdateSchoolAttendancePolicy(schoolId)
  const [selectedMode, setSelectedMode] = useState<AttendancePolicy>('daily_presence')

  // Sync the local choice from the resolved policy once loaded.
  useEffect(() => {
    if (policy?.effectiveMode) setSelectedMode(policy.effectiveMode)
  }, [policy?.effectiveMode])

  if (isLoading || !policy) {
    return <div className="h-64 animate-pulse rounded-2xl bg-[rgb(var(--background-secondary))]" />
  }

  const dirty = selectedMode !== policy.effectiveMode
  const modeLabel = (mode: AttendancePolicy) => t(`schoolPages.attendance.modes.${mode}.label`)
  const source =
    policy.modeSource === 'school'
      ? t('schoolPages.attendance.source.school')
      : policy.archetype
        ? t('schoolPages.attendance.source.archetype')
        : t('schoolPages.attendance.source.default')

  const handleSave = () => {
    updateMutation.mutate(selectedMode, {
      onSuccess: () => {
        toast.success(t('schoolPages.attendance.saved', { mode: modeLabel(selectedMode) }))
      },
      onError: (err: unknown) => {
        toast.error(serverErrorMessage(err, t))
      },
    })
  }

  return (
    <>
      <SettingsCard title={t('schoolPages.attendance.cardTitle')} description={t('schoolPages.attendance.cardSub')}>
        <div className="flex items-center gap-3">
          <ModeTile mode={policy.effectiveMode} />
          <span className="min-w-0">
            <b className="block text-sm font-semibold text-[rgb(var(--text-primary))]">
              {t('schoolPages.attendance.current', { mode: modeLabel(policy.effectiveMode) })}
            </b>
            <span className="block text-sm text-[rgb(var(--text-secondary))]">{source}</span>
          </span>
        </div>

        <RadioGroup
          variant="card"
          aria-label={t('schoolPages.attendance.cardTitle')}
          options={MODES.map((mode) => ({
            value: mode,
            label: modeLabel(mode),
            description: t(`schoolPages.attendance.modes.${mode}.description`),
          }))}
          value={selectedMode}
          onChange={(v) => setSelectedMode(v as AttendancePolicy)}
          disabled={!isAdmin}
        />

        {/* Only meaningful class by class; read-only until a school setting exists. */}
        {selectedMode === 'per_section_granular' && (
          <div>
            <SettingsRow
              title={t('schoolPages.attendance.threshold.title')}
              description={t('schoolPages.attendance.threshold.sub')}
              action={
                <span className="text-[rgb(var(--text-primary))]">
                  {t('schoolPages.attendance.threshold.value', { pct: policy.countingPolicy.granularPresenceThresholdPct })}
                </span>
              }
            />
          </div>
        )}

        {!isAdmin && <p className="m-0 text-sm text-[rgb(var(--text-tertiary))]">{t('schoolPages.attendance.adminOnly')}</p>}
      </SettingsCard>

      <StaffAttendanceSetting schoolId={schoolId} />

      {isAdmin && (
        <UnsavedChangesBar
          isDirty={dirty}
          onReset={() => setSelectedMode(policy.effectiveMode)}
          onSave={handleSave}
          isSaving={updateMutation.isPending}
        />
      )}
    </>
  )
}
