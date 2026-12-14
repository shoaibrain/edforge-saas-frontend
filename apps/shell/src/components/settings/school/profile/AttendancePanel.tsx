/**
 * The School profile's attendance rules editor (C-04): how this school takes
 * attendance, in a side panel (a sheet on a phone). Organization admins only
 * (the server's rule for PATCH /schools/:id/configuration).
 *
 *   - daily_presence        one mark a day; other classes see it locked
 *   - per_section_granular  each class marks; the day rolls up by a threshold
 *
 * The resolved policy (GET /academics/attendance/policy) is read only when the
 * panel opens, so the page itself adds no request. The staff attendance
 * switch saves on its own, as it does everywhere.
 */
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { showErrorToast } from '@/components/RequestIdRef'
import { useTranslation } from '@edforge/i18n'
import { Button, Modal, ModalFooter, RadioGroup, Skeleton } from '@edforge/ui'
import type { AttendancePolicy } from '@aibrains/shared-types'
import { useSchoolAttendancePolicy, useUpdateSchoolAttendancePolicy } from '@/hooks/useAttendancePolicy'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { StaffAttendanceSetting } from '@/components/settings/StaffAttendanceSetting'

const MODES: readonly AttendancePolicy[] = ['daily_presence', 'per_section_granular']

export function AttendancePanel({ schoolId, onClose }: { schoolId: string; onClose: () => void }) {
  const { t } = useTranslation('settings')
  const { data: policy, isLoading } = useSchoolAttendancePolicy(schoolId)
  const update = useUpdateSchoolAttendancePolicy(schoolId)
  const [mode, setMode] = useState<AttendancePolicy | null>(null)
  useEffect(() => {
    if (policy?.effectiveMode) setMode((m) => m ?? policy.effectiveMode)
  }, [policy?.effectiveMode])
  const label = (m: AttendancePolicy) => t(`schoolPages.attendance.modes.${m}.label`)

  const save = () => {
    if (!mode || mode === policy?.effectiveMode) return onClose()
    update.mutate(mode, {
      onSuccess: () => {
        toast.success(t('schoolPages.attendance.saved', { mode: label(mode) }))
        onClose()
      },
      onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
    })
  }

  return (
    <Modal
      presentation="panel"
      open
      onClose={() => !update.isPending && onClose()}
      title={t('schoolPages.profile.edit.attendance')}
      description={t('schoolPages.attendance.cardSub')}
      size="md"
    >
      <div className="flex flex-col gap-4">
        {isLoading || !policy || !mode ? (
          <Skeleton className="h-40 w-full" />
        ) : (
          <>
            <RadioGroup
              variant="card"
              aria-label={t('schoolPages.attendance.cardTitle')}
              options={MODES.map((m) => ({ value: m, label: label(m), description: t(`schoolPages.attendance.modes.${m}.description`) }))}
              value={mode}
              onChange={(v) => setMode(v as AttendancePolicy)}
            />
            {mode === 'per_section_granular' && (
              <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
                {t('schoolPages.profile.rows.threshold')}{' '}
                <b className="font-semibold text-[rgb(var(--text-primary))]">
                  {t('schoolPages.attendance.threshold.value', { pct: policy.countingPolicy.granularPresenceThresholdPct })}
                </b>
              </p>
            )}
          </>
        )}
        <StaffAttendanceSetting schoolId={schoolId} />
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={update.isPending}>
          {t('common.cancel')}
        </Button>
        <Button onClick={save} isLoading={update.isPending} disabled={!mode}>
          {t('common.save')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
