/**
 * Records leave for someone else: the request is made, then approved. The server
 * keeps no key for a request, so a second try first reads whether the first one
 * arrived. A request that was made and not approved stays waiting until it is
 * approved, or taken back because the form was changed.
 */
import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { CreateLeaveRequestDto, LeaveRequestResponseDto } from '@aibrains/shared-types'
import { alreadyAsked, isTaken, isWaiting } from '../lib/people'
import { staffService } from '../services/staff.service'
import { staffKeys, useApproveLeave, useCancelLeave, useCreateLeaveRequest } from './useStaff'

/** `failed`: nothing was saved. `waiting`: the request was made, and is not approved. */
export type RecordState = 'idle' | 'sending' | 'failed' | 'waiting'

const stands = (status: string) => isWaiting(status) || isTaken(status)

export function useRecordLeave(notes: { approval: string; undo: string }) {
  const client = useQueryClient()
  const { mutateAsync: create } = useCreateLeaveRequest()
  const { mutateAsync: approve } = useApproveLeave()
  const { mutateAsync: cancel } = useCancelLeave()
  const sending = useRef(false)
  const tried = useRef<{ key: string; staffId: string; leaveId?: string }>(undefined)
  const [state, setState] = useState<RecordState>('idle')

  const takeBack = useCallback((staffId: string, leaveId: string) => cancel({ staffId, leaveId, data: { cancellationReason: notes.undo } }), [cancel, notes.undo])

  const record = useCallback(
    async (staffId: string, data: CreateLeaveRequestDto): Promise<LeaveRequestResponseDto | undefined> => {
      if (sending.current) return undefined
      sending.current = true
      setState('sending')
      const key = JSON.stringify([staffId, data])
      try {
        const last = tried.current
        if (last?.leaveId && last.key !== key) {
          await takeBack(last.staffId, last.leaveId)
          tried.current = undefined
        }
        let made: LeaveRequestResponseDto | undefined
        if (tried.current?.key === key) {
          const leaves = await client.fetchQuery({ queryKey: staffKeys.leave(staffId), queryFn: () => staffService.getLeaveRequests(staffId), staleTime: 0 })
          made = alreadyAsked(leaves, data, stands)
        } else tried.current = { key, staffId }
        made ??= await create({ staffId, data })
        tried.current = { key, staffId, leaveId: made.leaveId }
        const done = isTaken(made.status) ? made : await approve({ staffId, leaveId: made.leaveId, data: { approvalNotes: notes.approval } })
        tried.current = undefined
        setState('idle')
        return { ...made, ...done }
      } catch {
        setState(tried.current?.leaveId ? 'waiting' : 'failed')
        return undefined
      } finally {
        sending.current = false
      }
    },
    [approve, client, create, notes.approval, takeBack],
  )

  return { state, record, takeBack }
}
