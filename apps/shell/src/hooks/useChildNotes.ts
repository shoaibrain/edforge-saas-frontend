/**
 * What the school told a family about one child: health room visits and incidents.
 * Two reads, each behind its own server switch. A switched-off read is left out;
 * any other failure is reported, so an unread note is never mistaken for none.
 */
import { useQueries, useQueryClient, useMutation } from '@tanstack/react-query'
import { readDomainCode } from '@edforge/api-client'
import { apiGet, apiPost } from '../lib/api'
import { usePortalRequest } from '../lib/portal-role'

type NoteKind = 'health' | 'incident'

export interface ChildNote {
  kind: NoteKind
  id: string
  at: string
  message: string
  toldAt: string
  readAt: string | null
}

interface ServerNote {
  visitId?: string
  incidentId?: string
  arrivedAt?: string
  occurredAt?: string
  message: string
  toldAt: string
  acknowledgedAt: string | null
}

type Request = ReturnType<typeof usePortalRequest>

/** Each path is written out so the school check can read it. */
const SOURCES = {
  health: {
    off: 'HEALTH_ROOM_DISABLED',
    list: (studentId: string, request: Request) => apiGet<{ items: ServerNote[] }>('/academics/health-room/family', { studentId }, request),
    read: (id: string, studentId: string, request: Request) => apiPost<ServerNote>(`/academics/health-room/visits/${id}/acknowledge`, { studentId }, request),
  },
  incident: {
    off: 'INCIDENTS_DISABLED',
    list: (studentId: string, request: Request) => apiGet<{ items: ServerNote[] }>('/academics/incidents/family', { studentId }, request),
    read: (id: string, studentId: string, request: Request) => apiPost<ServerNote>(`/academics/incidents/${id}/acknowledge`, { studentId }, request),
  },
} as const
const KINDS = ['health', 'incident'] as const

const toNote = (kind: NoteKind, n: ServerNote): ChildNote => ({
  kind,
  id: (kind === 'health' ? n.visitId : n.incidentId)!,
  at: (kind === 'health' ? n.arrivedAt : n.occurredAt)!,
  message: n.message,
  toldAt: n.toldAt,
  readAt: n.acknowledgedAt,
})

export function useChildNotes(studentId: string) {
  const request = usePortalRequest()
  const reads = useQueries({
    queries: KINDS.map((kind) => ({
      queryKey: ['portal-child-notes', kind, studentId],
      queryFn: async (): Promise<ChildNote[] | 'off'> => {
        try {
          const { items } = await SOURCES[kind].list(studentId, request)
          return items.map((n) => toNote(kind, n))
        } catch (error) {
          if (readDomainCode(error) === SOURCES[kind].off) return 'off' as const
          throw error
        }
      },
    })),
  })

  const parts = KINDS.map((kind, i) => {
    const read = reads[i]
    const off = read.data === 'off'
    return {
      kind,
      off,
      failed: !off && (read.isError || (read.isPaused && !read.data)),
      loading: read.isPending && !read.isPaused,
      notes: Array.isArray(read.data) ? read.data : [],
      retry: () => void read.refetch(),
    }
  })
  const notes = parts.flatMap((p) => p.notes).sort((a, b) => b.at.localeCompare(a.at))

  return {
    notes,
    unread: notes.filter((n) => !n.readAt),
    failed: parts.filter((p) => p.failed),
    loading: parts.some((p) => p.loading),
    off: parts.every((p) => p.off),
  }
}

export function useReadNote(studentId: string, note: ChildNote) {
  const request = usePortalRequest()
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => SOURCES[note.kind].read(note.id, studentId, request),
    onSuccess: (saved) => {
      client.setQueryData<ChildNote[] | 'off'>(['portal-child-notes', note.kind, studentId], (held) =>
        Array.isArray(held) ? held.map((n) => (n.id === note.id ? toNote(note.kind, saved) : n)) : held,
      )
    },
  })
}
