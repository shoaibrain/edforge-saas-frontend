import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { readApiError } from '@edforge/api-client'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import { enqueueSave } from '@edforge/api-client/save-queue'
import { useHigToast } from '@edforge/ui'
import { addEvent, WAITING_EVENT, type NewEvent, type WaitingEvent } from '../../../../components/calendar'
import { ADD_WORDS } from './words'

export interface Adding {
  saving: boolean
  /** Why the last try didn't add it. */
  failed: string | undefined
  /** A changed form is a new try. */
  clear: () => void
  add: (event: NewEvent, day: string) => Promise<void>
}

const reasonOf = (error: unknown) => {
  const { status, code } = readApiError(error)
  if (code === 'CALENDAR_EVENT_DUPLICATE') return ADD_WORDS.already
  return status === 403 ? ADD_WORDS.notAllowed : ADD_WORDS.nothingSaved
}

/** Adds it, says so with Undo, and brings the calendar up to date. With no connection it waits on this device. */
export function useAddEvent(schoolId: string, online: boolean, onAdded: () => void): Adding {
  const client = useQueryClient()
  const toast = useHigToast()
  const keys = useRef(new IdempotencyKeys())
  const [state, setState] = useState<{ saving: boolean; failed?: string }>({ saving: false })
  const refresh = () => client.invalidateQueries({ queryKey: ['calendar'] })

  async function add(event: NewEvent, day: string) {
    if (!online) {
      enqueueSave<WaitingEvent>({ kind: WAITING_EVENT, payload: { schoolId, event }, label: event.title })
      toast({ message: ADD_WORDS.kept(day) })
      onAdded()
      return
    }
    setState({ saving: true })
    try {
      const undo = await addEvent(schoolId, event, keys.current.keyFor(event))
      keys.current.settle(event)
      setState({ saving: false })
      await refresh()
      onAdded()
      toast({
        message: ADD_WORDS.added(day, event.audience === 'whole_school' && event.familiesSee !== false),
        onUndo: () => void undo().catch(() => toast({ message: ADD_WORDS.undoFailed })).finally(refresh),
      })
    } catch (error) {
      keys.current.settle(event, error)
      setState({ saving: false, failed: reasonOf(error) })
    }
  }

  return { saving: state.saving, failed: state.failed, clear: () => state.failed !== undefined && setState({ saving: false }), add }
}
