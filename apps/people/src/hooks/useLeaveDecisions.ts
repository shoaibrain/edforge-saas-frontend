/**
 * Leave writes, one way on the phone and the desktop board (W2-E3, S3-18).
 *
 * `useLeaveDecisions` approves (with an optional note), turns down or cancels
 * a request with a toast either way and says whether the write went through;
 * `busy` holds the leave being decided. `approveAll` is the board's bulk Approve.
 *
 * `useRecordLeave` records leave (creates the request and approves it) or
 * only requests it. When the approval of a recorded request fails, a retry of
 * the same ask approves the request already made instead of creating a second
 * one; a different person, dates, type or length start afresh.
 */
import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { showErrorToast } from '../lib/requestIdToast'
import type { LeaveDurationType, LeaveType } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { useApproveLeave, useCancelLeave, useCreateLeaveRequest, useRejectLeave } from './useStaff'
import { parseApiError } from '../services/people.service'
import type { LeaveRow } from '../lib/people'

export function useLeaveDecisions() {
  const { t } = useTranslation('people')
  const approve = useApproveLeave()
  const reject = useRejectLeave()
  const cancel = useCancelLeave()
  const [busy, setBusy] = useState<string>()
  const run = async (row: LeaveRow, go: () => Promise<unknown>, done: string): Promise<boolean> => {
    setBusy(row.leave.leaveId)
    try {
      await go()
      toast.success(done)
      return true
    } catch (err) {
      showErrorToast(parseApiError(err).message, err)
      return false
    } finally {
      setBusy(undefined)
    }
  }
  const ids = (row: LeaveRow) => ({ staffId: row.leave.staffId, leaveId: row.leave.leaveId })
  return {
    busy,
    approve: (row: LeaveRow, note = '') =>
      run(row, () => approve.mutateAsync({ ...ids(row), data: note ? { approvalNotes: note } : {} }), t('leaveBoard.done.approved', { name: row.leave.staffName })),
    turnDown: (row: LeaveRow, reason: string) =>
      run(row, () => reject.mutateAsync({ ...ids(row), data: { rejectionReason: reason } }), t('leaveBoard.done.turnedDown', { name: row.leave.staffName })),
    cancel: (row: LeaveRow, reason: string) =>
      run(row, () => cancel.mutateAsync({ ...ids(row), data: { cancellationReason: reason } }), t('leaveBoard.done.cancelled', { name: row.leave.staffName })),
    /** Bulk Approve: one request after another, then one toast for what went through and one naming what did not. */
    approveAll: async (rows: readonly LeaveRow[]): Promise<void> => {
      const failed: string[] = []
      let done = 0
      for (const row of rows) {
        setBusy(row.leave.leaveId)
        try {
          await approve.mutateAsync({ ...ids(row), data: {} })
          done += 1
        } catch {
          failed.push(row.leave.staffName)
        }
      }
      setBusy(undefined)
      if (done) toast.success(t('leaveBoard.done.approvedMany', { count: done }))
      if (failed.length) toast.error(t('leaveBoard.done.approveFailed', { count: failed.length, names: failed.join(', ') }))
    },
  }
}

export interface LeaveAsk {
  staffId: string
  leaveType: LeaveType
  startDate: string
  endDate: string
  durationType: LeaveDurationType
  reason?: string
}

export function useRecordLeave() {
  const { t } = useTranslation('people')
  const create = useCreateLeaveRequest()
  const approve = useApproveLeave()
  const [busy, setBusy] = useState(false)
  const created = useRef<{ key: string; leaveId: string; staffName: string } | undefined>(undefined)

  /** Records (`approveIt`) or requests leave; the request made, or null when it was refused. */
  const submit = async (ask: LeaveAsk, approveIt: boolean): Promise<{ leaveId: string; staffName: string } | null> => {
    setBusy(true)
    const reason = ask.reason?.trim()
    const key = [ask.staffId, ask.startDate, ask.endDate, ask.leaveType, ask.durationType, approveIt].join('|')
    if (created.current?.key !== key) created.current = undefined
    try {
      if (!created.current) {
        const made = await create.mutateAsync({
          staffId: ask.staffId,
          data: { leaveType: ask.leaveType, startDate: ask.startDate, endDate: ask.endDate, durationType: ask.durationType, ...(reason && { reason }) },
        })
        created.current = { key, leaveId: made.leaveId, staffName: made.staffName }
      }
      const made = created.current
      if (approveIt) await approve.mutateAsync({ staffId: ask.staffId, leaveId: made.leaveId, data: { approvalNotes: t('leaveBoard.record.note') } })
      created.current = undefined
      toast.success(approveIt ? t('leaveBoard.done.recorded', { name: made.staffName }) : t('leaveBoard.phone.requested', { name: made.staffName }))
      return { leaveId: made.leaveId, staffName: made.staffName }
    } catch (err) {
      showErrorToast(parseApiError(err).message, err)
      return null
    } finally {
      setBusy(false)
    }
  }

  /** Forget a half-done record (Record leave was closed). */
  const forget = useCallback(() => {
    created.current = undefined
  }, [])

  return { busy, submit, forget }
}
