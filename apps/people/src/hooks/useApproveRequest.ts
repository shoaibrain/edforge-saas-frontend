/** Approves a request from the Leave page. The server takes an answer once, so after a failure the request is read again: the first try may have arrived. */
import { useCallback, useRef, useState } from 'react'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { isTaken } from '../lib/people'
import { staffService } from '../services/staff.service'
import { useApproveLeave } from './useStaff'

export function useApproveRequest() {
  const { mutateAsync } = useApproveLeave()
  const sending = useRef(false)
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle')

  const approve = useCallback(
    async ({ staffId, leaveId }: LeaveRequestResponseDto): Promise<boolean> => {
      if (sending.current) return false
      sending.current = true
      setState('sending')
      try {
        await mutateAsync({ staffId, leaveId, data: {} })
        setState('idle')
        return true
      } catch {
        const now = await staffService.getLeaveRequests(staffId).then((all) => all.find((l) => l.leaveId === leaveId), () => undefined)
        const done = !!now && isTaken(now.status)
        setState(done ? 'idle' : 'failed')
        return done
      } finally {
        sending.current = false
      }
    },
    [mutateAsync],
  )
  return { state, approve }
}
