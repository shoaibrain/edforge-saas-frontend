/**
 * Sends the signed-in person's own request, and takes it back. The server keeps
 * no key for a request, so a second try first reads whether the first one arrived.
 */
import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { CreateLeaveRequestDto, LeaveRequestResponseDto } from '@aibrains/shared-types'
import { leaveKeys, useCancelStaffLeave, useRecordStaffLeave } from '@edforge/api-client/hooks'
import { alreadyAsked } from '../lib/people'

export function useAskLeave(staffId: string) {
  const client = useQueryClient()
  const { mutateAsync: create } = useRecordStaffLeave()
  const { mutateAsync: cancel } = useCancelStaffLeave()
  const sending = useRef(false)
  const [state, setState] = useState<'idle' | 'sending' | 'failed'>('idle')

  const send = useCallback(
    async (body: CreateLeaveRequestDto, again: boolean): Promise<LeaveRequestResponseDto | undefined> => {
      if (sending.current) return undefined
      sending.current = true
      setState('sending')
      try {
        let asked: LeaveRequestResponseDto | undefined
        if (again) {
          const queryKey = leaveKeys.person(staffId)
          await client.refetchQueries({ queryKey }, { throwOnError: true })
          asked = alreadyAsked(client.getQueryData<LeaveRequestResponseDto[]>(queryKey) ?? [], body)
        }
        asked ??= await create({ staffId, ...body })
        setState('idle')
        return asked
      } catch {
        setState('failed')
        return undefined
      } finally {
        sending.current = false
      }
    },
    [client, create, staffId],
  )

  const takeBack = useCallback((leaveId: string, cancellationReason: string) => cancel({ staffId, leaveId, cancellationReason }), [cancel, staffId])
  return { state, send, takeBack }
}
