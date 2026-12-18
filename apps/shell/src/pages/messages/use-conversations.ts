/**
 * Staff conversations' reads and writes. Lists and open threads refresh while
 * the tab is visible (no sockets: a poll is cheap and enough); a send shows at
 * once, and a failed one stays on screen with Retry under the same
 * `clientMessageId`, so the server never sends it twice.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { apiGet } from '@edforge/api-client'
import {
  conversationKeys,
  getConversationMessages,
  listConversations,
  markConversationRead,
  sendConversationMessage,
  startConversation,
  type ConversationTranscript,
  type StartConversationInput,
} from '@edforge/api-client/school-life'
import type { ConversationListDto } from '@aibrains/shared-types'
import { useAppStore } from '../../stores/app.store'
import { UNREAD_KEY } from '../../hooks/useMessagesUnread'
import { useCurrentUserProfile } from '../../hooks/useCurrentUserAvatar'
import { mergeMessages, partyKey, staffParty } from './conversation-model'
import { isSwitchedOff } from './use-inbox'

const visible = () => (typeof document === 'undefined' || document.visibilityState === 'visible')

/** The signed-in person as a conversation party: their staff record. Null until the profile is read, or for someone with no staff record. */
export function useMe() {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const { data, isPending } = useCurrentUserProfile()
  const party = data?.staffId ? staffParty(data.staffId) : null
  return { schoolId, party, me: party ? partyKey(party) : '', ready: !isPending }
}

export function useConversationList(schoolId: string | null, enabled: boolean) {
  const query = useInfiniteQuery({
    queryKey: conversationKeys.list(schoolId ?? ''),
    queryFn: ({ pageParam }) => listConversations(schoolId!, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.cursor,
    enabled: enabled && !!schoolId,
    staleTime: 10_000,
    refetchInterval: () => (visible() ? 20_000 : false),
    retry: (count, error) => count < 1 && !isSwitchedOff(error),
  })
  const items = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data])
  return { query, items }
}

export function useTranscript(schoolId: string | null, conversationId: string | null) {
  const query = useInfiniteQuery({
    queryKey: conversationKeys.messages(schoolId ?? '', conversationId ?? ''),
    queryFn: ({ pageParam }) => getConversationMessages(schoolId!, conversationId!, pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => last.nextBefore,
    enabled: !!schoolId && !!conversationId,
    staleTime: 5_000,
    refetchInterval: () => (visible() ? 8_000 : false),
    retry: 1,
  })
  const messages = useMemo(() => mergeMessages(query.data?.pages.map((p) => p.items) ?? []), [query.data])
  const reads: ConversationTranscript['reads'] = query.data?.pages[0]?.reads ?? []
  return { query, messages, reads }
}

/** Marks the thread read up to its newest message once it is on screen, and clears its unread count in the list at once. */
export function useMarkRead(schoolId: string | null, conversationId: string | null, newest: number, mine: number, ready: boolean) {
  const queryClient = useQueryClient()
  const sent = useRef(0)
  useEffect(() => {
    sent.current = 0
  }, [conversationId])
  useEffect(() => {
    if (!schoolId || !conversationId || !ready || newest <= mine || newest <= sent.current) return
    sent.current = newest
    markConversationRead(schoolId, conversationId, newest)
      .then(() => {
        queryClient.setQueryData<InfiniteData<ConversationListDto, string | undefined>>(conversationKeys.list(schoolId), (data) =>
          data && { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.map((c) => (c.conversationId === conversationId ? { ...c, unread: 0 } : c)) })) },
        )
        void queryClient.invalidateQueries({ queryKey: UNREAD_KEY })
        return queryClient.invalidateQueries({ queryKey: conversationKeys.messages(schoolId, conversationId) })
      })
      .catch(() => {
        sent.current = 0
      })
  }, [schoolId, conversationId, newest, mine, ready, queryClient])
}

export interface Outgoing {
  clientMessageId: string
  text: string
  replyToSeq?: number
  failed: boolean
}

/** Messages this person has sent from this screen that the server has not confirmed yet. */
export function useOutbox(schoolId: string | null, conversationId: string | null) {
  const queryClient = useQueryClient()
  const [outbox, setOutbox] = useState<Outgoing[]>([])
  useEffect(() => setOutbox([]), [conversationId])

  const send = useCallback(
    (item: Outgoing) => {
      if (!schoolId || !conversationId) return
      setOutbox((o) => (o.some((x) => x.clientMessageId === item.clientMessageId) ? o.map((x) => (x.clientMessageId === item.clientMessageId ? { ...x, failed: false } : x)) : [...o, item]))
      sendConversationMessage(schoolId, conversationId, { text: item.text, clientMessageId: item.clientMessageId, replyToSeq: item.replyToSeq })
        .then(async () => {
          await queryClient.invalidateQueries({ queryKey: conversationKeys.messages(schoolId, conversationId) })
          void queryClient.invalidateQueries({ queryKey: conversationKeys.list(schoolId) })
          setOutbox((o) => o.filter((x) => x.clientMessageId !== item.clientMessageId))
        })
        .catch(() => setOutbox((o) => o.map((x) => (x.clientMessageId === item.clientMessageId ? { ...x, failed: true } : x))))
    },
    [schoolId, conversationId, queryClient],
  )
  const discard = useCallback((id: string) => setOutbox((o) => o.filter((x) => x.clientMessageId !== id)), [])
  return { outbox, send, discard }
}

export function useStart(schoolId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: StartConversationInput) => startConversation(schoolId!, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: conversationKeys.list(schoolId ?? '') }),
  })
}

export interface Colleague {
  staffId: string
  name: string
  position?: string
}

interface StaffRow {
  staffId: string
  firstName?: string
  lastName?: string
  positionTitle?: string
}

/** Colleagues by name, for the new-conversation picker. */
export function useColleagues(schoolId: string | null, term: string) {
  return useQuery({
    queryKey: ['conversations', 'colleagues', schoolId, term],
    queryFn: async ({ signal }): Promise<Colleague[]> => {
      const page = await apiGet<{ items?: StaffRow[] } | StaffRow[]>('/staff', { schoolId, search: term, limit: 20 }, { signal })
      const rows = Array.isArray(page) ? page : page.items ?? []
      return rows.map((r) => ({ staffId: r.staffId, name: [r.firstName, r.lastName].filter(Boolean).join(' '), position: r.positionTitle })).filter((c) => c.name)
    },
    enabled: !!schoolId,
    staleTime: 60_000,
    retry: false,
  })
}
