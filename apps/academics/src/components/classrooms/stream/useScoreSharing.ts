/**
 * Flag `acadScoreSharing`: which of a classroom's assessments its families can
 * see, and the teacher's Share and Stop sharing. The page changes at once; the
 * write waits until the Undo window closes, so undoing Stop sharing keeps the
 * first shared date.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useFeature } from '@edforge/api-client/features'
import { showHigToast, useHigLabels } from '@edforge/ui'
import { apiDelete, apiGet, apiPut } from '../../../lib/api'

export const UNDO_MS = 6000

interface Share {
  assignmentId: string
  sharedAt: string
}

export type ShareState =
  | { kind: 'shared'; sharedAt?: string; failed?: boolean }
  | { kind: 'staff'; failed?: boolean }

export function useScoreSharing(schoolId: string, sectionId: string, toasts: { shared: string; stopped: string }) {
  const on = useFeature('acadScoreSharing')
  const client = useQueryClient()
  const labels = useHigLabels()
  const key = ['score-shares', schoolId, sectionId]
  const url = `/academics/grades/section/${sectionId}/shares`
  const list = useQuery({
    queryKey: key,
    queryFn: () => apiGet<{ items: Share[] }>(url, { schoolId }),
    enabled: on && !!schoolId,
    staleTime: 60 * 1000,
    retry: false,
  })

  /** What was asked and not yet confirmed by a read; `failed` keeps what the server still holds. */
  const [asked, setAsked] = useState<Record<string, { to: boolean; failed?: boolean }>>({})
  const pending = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; to: boolean }>())

  const drop = useCallback((id: string) => setAsked(({ [id]: _, ...rest }) => rest), [])

  const write = useCallback(
    async (id: string, to: boolean) => {
      const address = `/academics/grades/section/${sectionId}/shares/${encodeURIComponent(id)}?schoolId=${encodeURIComponent(schoolId)}`
      try {
        await (to ? apiPut(address) : apiDelete(address))
        await client.invalidateQueries({ queryKey: ['score-shares', schoolId, sectionId] })
        drop(id)
      } catch {
        setAsked((now) => ({ ...now, [id]: { to, failed: true } }))
      }
    },
    [client, schoolId, sectionId, drop],
  )

  const flush = useCallback(() => {
    for (const [id, { timer, to }] of pending.current) {
      clearTimeout(timer)
      void write(id, to)
    }
    pending.current.clear()
  }, [write])

  useEffect(() => {
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])

  const set = useCallback(
    (id: string, to: boolean) => {
      const waiting = pending.current.get(id)
      if (waiting) clearTimeout(waiting.timer)
      pending.current.set(id, {
        to,
        timer: setTimeout(() => {
          pending.current.delete(id)
          void write(id, to)
        }, UNDO_MS),
      })
      setAsked((now) => ({ ...now, [id]: { to } }))
      showHigToast(
        {
          message: to ? toasts.shared : toasts.stopped,
          duration: UNDO_MS,
          onUndo: () => {
            const held = pending.current.get(id)
            if (held) {
              clearTimeout(held.timer)
              pending.current.delete(id)
              drop(id)
            } else {
              // Already written (the pill was held open): take it back with a second write.
              setAsked((now) => ({ ...now, [id]: { to: !to } }))
              void write(id, !to)
            }
          },
        },
        labels.undo,
      )
    },
    [write, drop, toasts.shared, toasts.stopped, labels.undo],
  )

  const stateOf = (id: string): ShareState => {
    const server = list.data?.items.find((s) => s.assignmentId === id)
    const wish = asked[id]
    const shared = wish ? (wish.failed ? !wish.to : wish.to) : !!server
    return shared
      ? { kind: 'shared', sharedAt: wish && !wish.failed ? undefined : server?.sharedAt, failed: wish?.failed }
      : { kind: 'staff', failed: wish?.failed }
  }

  return { ready: on && list.isSuccess, stateOf, set }
}
