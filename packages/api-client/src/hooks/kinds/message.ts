/**
 * Message: conversations between people at the school. The server decides who
 * may write to whom. A send names its own `clientMessageId`, so a retry can't
 * send it twice.
 */
import type {
  ConversationListDto,
  ConversationMessageDto,
  ConversationMessagesDto,
  MarkWhatsappDto,
  SendConversationMessageDto,
  StartConversationDto,
  StartConversationResultDto,
  WhatsappQueueDto,
} from '@aibrains/shared-types'
import { apiGet, apiPost } from '../../index'
import { given, metaFor, seg, useKindPages, useKindRead, useKindWrite, type Access, type Id, type ListPage } from './read'

const BASE = '/messages/conversations'
const quiet = metaFor()

export const messageKeys = {
  list: (schoolId: Id) => ['conversations', 'list', schoolId] as const,
  supervised: (schoolId: Id) => ['conversations', 'supervised', schoolId] as const,
  messages: (schoolId: Id, conversationId: Id, before?: number) => ['conversations', 'messages', schoolId, conversationId, before ?? null] as const,
  supervisedMessages: (schoolId: Id, conversationId: Id, before?: number) => ['conversations', 'supervised-messages', schoolId, conversationId, before ?? null] as const,
  textQueue: (schoolId: Id) => ['whatsapp-queue', schoolId] as const,
}

const touched = [['conversations']]

async function conversationPage(path: string, schoolId: Id, cursor: string | undefined): Promise<ListPage<ConversationListDto['items'][number]>> {
  const page = await apiGet<ConversationListDto>(path, given({ schoolId, cursor }), quiet)
  return { items: page.items, hasMore: !!page.cursor, lastEvaluatedKey: page.cursor }
}

/** The person's own conversations, with how many messages they have not read in each. */
export function useConversations(schoolId: Id, { canRead }: Access = {}) {
  return useKindPages({
    queryKey: messageKeys.list(schoolId),
    fetch: (cursor) => conversationPage(BASE, schoolId, cursor),
    ready: !!schoolId, feature: 'acadConversations', canRead,
  })
}

/** Family and student conversations a leader may look over, to read only. */
export function useSupervisedConversations(schoolId: Id, { canRead }: Access = {}) {
  return useKindPages({
    queryKey: messageKeys.supervised(schoolId),
    fetch: (cursor) => conversationPage(`${BASE}/supervised`, schoolId, cursor),
    ready: !!schoolId, feature: 'acadConversations', canRead,
  })
}

/** Messages, newest page first. `nextBefore` in the answer asks for the older page. */
export function useConversationMessages(schoolId: Id, conversationId: Id, { before, supervised = false, canRead }: Access & { before?: number; supervised?: boolean } = {}) {
  const path = `${BASE}/${supervised ? 'supervised/' : ''}${seg(conversationId ?? '')}/messages`
  return useKindRead({
    queryKey: supervised ? messageKeys.supervisedMessages(schoolId, conversationId, before) : messageKeys.messages(schoolId, conversationId, before),
    fetch: () => apiGet<ConversationMessagesDto>(path, { schoolId, ...(before ? { before } : {}) }, quiet),
    ready: !!schoolId && !!conversationId, feature: 'acadConversations', canRead, staleTime: 0,
  })
}

export function useStartConversation(schoolId: Id) {
  return useKindWrite((body: Omit<StartConversationDto, 'schoolId'>) => apiPost<StartConversationResultDto>(BASE, { ...body, schoolId }, quiet), touched)
}

export function useSendMessage(schoolId: Id, conversationId: Id) {
  return useKindWrite(
    (body: Omit<SendConversationMessageDto, 'schoolId'>) => apiPost<ConversationMessageDto>(`${BASE}/${seg(conversationId ?? '')}/messages`, { ...body, schoolId }, quiet),
    touched,
  )
}

/** Marks everything up to message number `seq` as read. */
export function useMarkConversationRead(schoolId: Id, conversationId: Id) {
  return useKindWrite((seq: number) => apiPost<{ read: true }>(`${BASE}/${seg(conversationId ?? '')}/read`, { schoolId, seq }, quiet), touched)
}

// ── Absence notes ───────────────────────────────────────────────────────────

/**
 * Absence note: the queue staff work through, one family at a time, each with
 * a message ready to send from their own phone. The server asks for the right
 * to edit students; opening it to office staff and teachers is edforge #2373.
 */
export function useAbsenceNoteQueue(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.textQueue(schoolId),
    fetch: () => apiGet<WhatsappQueueDto>('/messages/whatsapp/queue', { schoolId }, quiet),
    ready: !!schoolId, feature: 'acadWhatsappQueue', canRead,
  })
}

/** What was done with one family: the chat was opened, or they were skipped. Never "delivered". */
export function useMarkAbsenceNote(schoolId: Id) {
  return useKindWrite(
    (body: Omit<MarkWhatsappDto, 'schoolId'>) => apiPost<{ status: 'opened' | 'skipped'; alreadyDone: boolean }>('/messages/whatsapp/queue/mark', { ...body, schoolId }, quiet),
    [messageKeys.textQueue(schoolId)],
  )
}
