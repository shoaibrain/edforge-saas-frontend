/** Approves or turns down a request from the Leave page. The server takes an answer once, so after a failure the request is read again: the first try may have arrived. */
import { useCallback, useRef, useState } from 'react'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { isTaken } from '../lib/people'
import { staffService } from '../services/staff.service'
import { useApproveLeave, useRejectLeave } from './useStaff'

export function useAnswerRequest() {
  const { mutateAsync: approveLeave } = useApproveLeave()
  const { mutateAsync: rejectLeave } = useRejectLeave()
  const sending = useRef(false)
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle')

  const send = useCallback(async ({ staffId, leaveId }: LeaveRequestResponseDto, go: () => Promise<unknown>, landed: (status: string) => boolean): Promise<boolean> => {
    if (sending.current) return false
    sending.current = true
    setState('sending')
    try {
      await go()
      setState('idle')
      return true
    } catch {
      const now = await staffService.getLeaveRequests(staffId).then((all) => all.find((l) => l.leaveId === leaveId), () => undefined)
      const done = !!now && landed(now.status)
      setState(done ? 'idle' : 'failed')
      return done
    } finally {
      sending.current = false
    }
  }, [])

  const approve = useCallback((leave: LeaveRequestResponseDto) => send(leave, () => approveLeave({ staffId: leave.staffId, leaveId: leave.leaveId, data: {} }), isTaken), [approveLeave, send])
  const turnDown = useCallback(
    (leave: LeaveRequestResponseDto, reason: string) => send(leave, () => rejectLeave({ staffId: leave.staffId, leaveId: leave.leaveId, data: { rejectionReason: reason } }), (status) => status === 'rejected'),
    [rejectLeave, send],
  )
  /** The failure belongs to the answer it was about, so changing the answer clears it. */
  const clear = useCallback(() => setState('idle'), [])
  return { state, approve, turnDown, clear }
}
