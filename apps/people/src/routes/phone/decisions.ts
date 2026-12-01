import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useApproveLeave, useCancelLeave, useRejectLeave } from '../../hooks/useStaff'
import { parseApiError } from '../../services/people.service'
import type { LeaveRow } from '../../lib/people'

/** Runs a leave decision with a toast either way; `busy` holds the leave being decided. */
export function useLeaveDecisions() {
  const { t } = useTranslation('people')
  const approve = useApproveLeave()
  const reject = useRejectLeave()
  const cancel = useCancelLeave()
  const [busy, setBusy] = useState<string>()
  const run = async (row: LeaveRow, go: () => Promise<unknown>, done: string, after?: () => void) => {
    setBusy(row.leave.leaveId)
    try {
      await go()
      toast.success(done)
      after?.()
    } catch (err) {
      toast.error(parseApiError(err).message)
    } finally {
      setBusy(undefined)
    }
  }
  return {
    busy,
    approve: (row: LeaveRow, after?: () => void) =>
      void run(row, () => approve.mutateAsync({ staffId: row.leave.staffId, leaveId: row.leave.leaveId, data: {} }), t('leaveBoard.done.approved', { name: row.leave.staffName }), after),
    turnDown: (row: LeaveRow, reason: string, after?: () => void) =>
      void run(row, () => reject.mutateAsync({ staffId: row.leave.staffId, leaveId: row.leave.leaveId, data: { rejectionReason: reason } }), t('leaveBoard.done.turnedDown', { name: row.leave.staffName }), after),
    cancel: (row: LeaveRow, reason: string, after?: () => void) =>
      void run(row, () => cancel.mutateAsync({ staffId: row.leave.staffId, leaveId: row.leave.leaveId, data: { cancellationReason: reason } }), t('leaveBoard.done.cancelled', { name: row.leave.staffName }), after),
  }
}

