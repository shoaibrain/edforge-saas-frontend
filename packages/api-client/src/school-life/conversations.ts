/**
 * Staff conversations (acadConversations), #2200 handoff 1.5: direct and group
 * threads between staff. The server decides who may message whom; a send
 * names a `clientMessageId` so a retry returns the first result instead of
 * sending twice. Messages are numbered (`seq`) per conversation; a read mark
 * is the newest `seq` a person has seen. Shapes: @aibrains/shared-types
 * 0.126.0 `messaging.schema`.
 */
import type {
  ConversationListDto,
  ConversationMessageDto,
  ConversationMessagesDto,
  ConversationPartyDto,
  ConversationSummaryDto,
  StartConversationResultDto,
} from '@aibrains/shared-types'
import { apiGet, apiPost } from '../index'

/** Conversations are staff-to-staff, so every call acts as staff even for a person who is also a parent. */
const STAFF = { meta: { roleContext: 'Staff' as const } }

export type Conversation = ConversationSummaryDto
export type ConversationMessage = ConversationMessageDto
export type ConversationParty = ConversationPartyDto
export type ConversationTranscript = ConversationMessagesDto

export const conversationKeys = {
  all: ['conversations'] as const,
  list: (schoolId: string) => ['conversations', 'list', schoolId] as const,
  messages: (schoolId: string, conversationId: string) => ['conversations', 'messages', schoolId, conversationId] as const,
}

const base = (conversationId?: string) => (conversationId ? `/messages/conversations/${encodeURIComponent(conversationId)}` : '/messages/conversations')

export function listConversations(schoolId: string, cursor?: string): Promise<ConversationListDto> {
  return apiGet<ConversationListDto>(base(), { schoolId, ...(cursor ? { cursor } : {}) }, STAFF)
}

export function getConversationMessages(schoolId: string, conversationId: string, before?: number, limit = 50): Promise<ConversationTranscript> {
  return apiGet<ConversationTranscript>(`${base(conversationId)}/messages`, { schoolId, limit, ...(before ? { before } : {}) }, STAFF)
}

export interface StartConversationInput {
  kind: 'direct' | 'group'
  parties: ConversationParty[]
  title?: string
  text: string
  clientMessageId: string
}

export function startConversation(schoolId: string, input: StartConversationInput): Promise<StartConversationResultDto> {
  return apiPost<StartConversationResultDto, StartConversationInput & { schoolId: string }>(base(), { ...input, schoolId }, STAFF)
}

export interface SendConversationInput {
  text: string
  clientMessageId: string
  replyToSeq?: number
}

export function sendConversationMessage(schoolId: string, conversationId: string, input: SendConversationInput): Promise<ConversationMessage> {
  return apiPost<ConversationMessage, SendConversationInput & { schoolId: string }>(`${base(conversationId)}/messages`, { ...input, schoolId }, STAFF)
}

export function markConversationRead(schoolId: string, conversationId: string, seq: number): Promise<unknown> {
  return apiPost(`${base(conversationId)}/read`, { schoolId, seq }, STAFF)
}
