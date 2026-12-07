/**
 * Profile: an employment status change dated ahead (scheduled from Change
 * status) shows until it runs, with its day and reason, and an organization
 * admin can cancel it before then (`GET` / `DELETE
 * /staff/:id/employment-status`). Nothing shows when none is pending or the
 * read fails.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { InlineAlert } from '@edforge/ui'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { useCancelScheduledEmploymentChange, useScheduledEmploymentChange } from '../../hooks/useStaff'
import { staffRefusal, statusLabel } from '../../lib/staff-lifecycle'

export function ScheduledChangeBanner({ staff, enabled }: { staff: Pick<StaffResponseDto, 'staffId' | 'firstName'>; enabled: boolean }) {
  const { t } = useTranslation('people')
  const { format } = useSchoolDate()
  const pending = useScheduledEmploymentChange(staff.staffId, enabled)
  const cancel = useCancelScheduledEmploymentChange()
  const [failed, setFailed] = useState<string | null>(null)
  const item = enabled ? pending.data : null
  if (!item) return null

  const status = statusLabel(t, item.employmentStatus)
  const date = format(item.effectiveDate, 'medium', { secondary: true })
  const undo = async () => {
    setFailed(null)
    try {
      await cancel.mutateAsync({ staffId: staff.staffId })
      toast.success(t('profile.scheduled.cancelled', { name: staff.firstName, status }))
    } catch (err) {
      setFailed(staffRefusal(err, t, staff.firstName)?.text ?? t('profile.scheduled.cancelFailed'))
    }
  }

  return (
    <InlineAlert variant="info" title={t('profile.scheduled.title', { name: staff.firstName, status, date })}>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="min-w-0 flex-1">{item.reason ? t('profile.scheduled.reason', { reason: item.reason }) : t('profile.scheduled.body')}</span>
        <button
          type="button"
          className="inline-flex h-11 shrink-0 items-center rounded-lg border border-[rgb(var(--border-primary)/0.5)] px-3.5 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] focus-visible:ring-offset-1 disabled:opacity-50 md:h-9"
          onClick={() => void undo()}
          disabled={cancel.isPending}
        >
          {t('profile.scheduled.cancel')}
        </button>
      </span>
      {failed && <span className="mt-1.5 block font-semibold" role="alert">{failed}</span>}
    </InlineAlert>
  )
}
