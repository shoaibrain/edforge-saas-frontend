/**
 * The inbox's reads and writes: pages of notes by cursor, and marking a note
 * read (in the cache at once; the server's answer settles it).
 */
import { useCallback, useMemo, useRef } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { readApiError, type RoleContext } from '@edforge/api-client'
import { listSystemNotes, markSystemNoteRead, messagesKeys, type SystemNote } from '@edforge/api-client/school-life'
import type { SystemInboxDto } from '@aibrains/shared-types'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { portalPersona } from '../../lib/phone-persona'
import { UNREAD_KEY } from '../../hooks/useMessagesUnread'
import { isUnread, noteKey } from './inbox-model'

export type InboxAudience = 'parent' | 'student' | 'staff'

/** Who the inbox is for: it follows the role the person acts in at the school. */
export function useInboxAudience(): { schoolId: string | null; audience: InboxAudience; role: RoleContext } {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const portal = portalPersona(user, schoolId)
  const audience: InboxAudience = portal ?? 'staff'
  const role: RoleContext = portal === 'parent' ? 'Parent' : portal === 'student' ? 'Student' : 'Staff'
  return { schoolId, audience, role }
}

/** The route answers 404 while the school's messages are switched off. */
export const isSwitchedOff = (error: unknown) => {
  const info = readApiError(error)
  return info.status === 404 || (info.code?.endsWith('_DISABLED') ?? false)
}

type Pages = InfiniteData<SystemInboxDto, string | undefined>

export function useInbox(schoolId: string | null, role: RoleContext, enabled: boolean) {
  const queryClient = useQueryClient()
  const key = useMemo(() => messagesKeys.inbox(schoolId ?? '', role), [schoolId, role])
  const query = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => listSystemNotes(schoolId!, pageParam, role),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.cursor,
    enabled: enabled && !!schoolId,
    staleTime: 30_000,
    retry: (count, error) => count < 1 && !isSwitchedOff(error),
  })

  const notes = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data])

  const setRead = useCallback(
    (keys: ReadonlySet<string>, readAt: string | undefined) =>
      queryClient.setQueryData<Pages>(key, (data) =>
        data && {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((n) => (keys.has(noteKey(n)) ? { ...n, readAt } : n)),
          })),
        },
      ),
    [queryClient, key],
  )

  const read = useMutation({
    mutationFn: async (toRead: SystemNote[]) => {
      await Promise.all(toRead.map((n) => markSystemNoteRead(schoolId!, n, role)))
    },
    onMutate: (toRead) => {
      const keys = new Set(toRead.map(noteKey))
      setRead(keys, new Date().toISOString())
      return keys
    },
    onError: (_error, _vars, keys) => {
      if (keys) setRead(keys, undefined)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: UNREAD_KEY }),
  })

  // A note is sent once however often a screen asks (an effect runs twice in development).
  const asked = useRef(new Set<string>())
  const { mutate } = read
  const markRead = useCallback(
    (toRead: SystemNote[]) => {
      const unread = toRead.filter((n) => isUnread(n) && !asked.current.has(noteKey(n)))
      if (unread.length === 0 || !schoolId) return
      for (const n of unread) asked.current.add(noteKey(n))
      mutate(unread, { onError: () => unread.forEach((n) => asked.current.delete(noteKey(n))) })
    },
    [mutate, schoolId],
  )

  return { query, notes, markRead }
}
