/**
 * Decides a request on someone's own leave page: approve (with an optional
 * note), turn down or cancel, with a toast either way. `busy` holds the leave
 * being decided and `after` runs only once the write went through.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { showErrorToast } from '../lib/requestIdToast'
import { useTranslation } from '@edforge/i18n'
import { useApproveLeave, useCancelLeave, useRejectLeave } from './useStaff'
import { parseApiError } from '../services/people.service'
import type { LeaveRow } from '../lib/people'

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
      showErrorToast(parseApiError(err).message, err)
    } finally {
      setBusy(undefined)
    }
  }
  const ids = (row: LeaveRow) => ({ staffId: row.leave.staffId, leaveId: row.leave.leaveId })
  return {
    busy,
    approve: (row: LeaveRow, after?: () => void, note = '') =>
      void run(row, () => approve.mutateAsync({ ...ids(row), data: note ? { approvalNotes: note } : {} }), t('leaveBoard.done.approved', { name: row.leave.staffName }), after),
    turnDown: (row: LeaveRow, reason: string, after?: () => void) =>
      void run(row, () => reject.mutateAsync({ ...ids(row), data: { rejectionReason: reason } }), t('leaveBoard.done.turnedDown', { name: row.leave.staffName }), after),
    cancel: (row: LeaveRow, reason: string, after?: () => void) =>
      void run(row, () => cancel.mutateAsync({ ...ids(row), data: { cancellationReason: reason } }), t('leaveBoard.done.cancelled', { name: row.leave.staffName }), after),
  }
}
