/**
 * The Cheques page's clearing desk (#1505). The API never reopens a settled
 * cheque, so Undo is a short hold on this device: "Mark cleared" hides the
 * row and shows the toast, and only when the hold ends does the clearance go
 * into the shared save queue (which sends it, or keeps it until the device is
 * back online). Leaving the page ends every hold at once.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { discardSave } from '@edforge/api-client/save-queue'
import { useWaitingSaves, type WaitingSave } from '@edforge/config/waiting-saves'
import { paymentKeys } from '@edforge/finance-services'
import { CHEQUE_CLEARANCE_KIND, queueClearance } from './cheque-clearance-queue'

/** How long Undo stays on the toast before the clearance is sent. */
export const UNDO_MS = 5000

interface Hold {
  timer: ReturnType<typeof setTimeout>
  label: string
}

export interface ChequeDesk {
  /** Rows to leave out: held for Undo, waiting to send, or sent and not yet read back. */
  hidden: ReadonlySet<string>
  /** Clearances the server refused, by payment id. */
  parked: ReadonlyMap<string, WaitingSave>
  /** Holds the clearance for Undo, then queues it. Returns Undo. */
  clear: (paymentId: string, label: string) => () => void
}

export function useChequeDesk(schoolId: string): ChequeDesk {
  const queryClient = useQueryClient()
  const holds = useRef(new Map<string, Hold>())
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set())
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set())
  const allSaves = useWaitingSaves()

  const saves = useMemo(
    () => allSaves.filter((s) => s.kind === CHEQUE_CLEARANCE_KIND && s.subject?.schoolId === schoolId && !!s.subject?.paymentId),
    [allSaves, schoolId],
  )

  const commit = useCallback(
    (paymentId: string) => {
      const hold = holds.current.get(paymentId)
      if (!hold) return
      clearTimeout(hold.timer)
      holds.current.delete(paymentId)
      queueClearance({ schoolId, paymentId }, hold.label)
      setHeld(new Set(holds.current.keys()))
    },
    [schoolId],
  )

  const clear = useCallback(
    (paymentId: string, label: string) => {
      for (const s of saves) if (s.subject?.paymentId === paymentId && s.status === 'parked') discardSave(s.id)
      const existing = holds.current.get(paymentId)
      if (existing) clearTimeout(existing.timer)
      holds.current.set(paymentId, { timer: setTimeout(() => commit(paymentId), UNDO_MS), label })
      setHeld(new Set(holds.current.keys()))
      return () => {
        const hold = holds.current.get(paymentId)
        if (!hold) return
        clearTimeout(hold.timer)
        holds.current.delete(paymentId)
        setHeld(new Set(holds.current.keys()))
      }
    },
    [commit, saves],
  )

  useEffect(() => {
    const pending = holds.current
    return () => {
      for (const paymentId of [...pending.keys()]) {
        const hold = pending.get(paymentId)
        if (!hold) continue
        clearTimeout(hold.timer)
        pending.delete(paymentId)
        queueClearance({ schoolId, paymentId }, hold.label)
      }
    }
  }, [schoolId])

  const sentKey = saves.filter((s) => s.status === 'sent').map((s) => s.subject!.paymentId).join('|')
  useEffect(() => {
    if (!sentKey) return
    const ids = sentKey.split('|')
    setSent((prev) => (ids.every((id) => prev.has(id)) ? prev : new Set([...prev, ...ids])))
    void queryClient.invalidateQueries({ queryKey: paymentKeys.all })
  }, [sentKey, queryClient])

  return useMemo(() => {
    const hidden = new Set<string>([...held, ...sent])
    const parked = new Map<string, WaitingSave>()
    for (const s of saves) {
      const id = s.subject!.paymentId
      if (s.status === 'parked') parked.set(id, s)
      else hidden.add(id)
    }
    for (const id of parked.keys()) hidden.delete(id)
    return { hidden, parked, clear }
  }, [held, sent, saves, clear])
}
