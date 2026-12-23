/**
 * Conversations (acadConversations, #1798): staff with colleagues, a teacher
 * with a family or a student about one child, and a family with the school
 * office (acadOfficeInbox). One list per person; the role they act in decides
 * which party they are, so every call names it. The server decides who may
 * write to whom. A send names a `clientMessageId`, so a retry returns the
 * first result instead of sending twice. Supervised reads are for school
 * leaders only (403 SUPERVISION_NOT_ALLOWED for anyone else) and the server
 * records every opening before it answers.
 * Shapes: @aibrains/shared-types 0.127.0 `messaging.schema`.
 */
import type {
  ConversationAttachmentDownloadDto,
  ConversationAttachmentUploadDto,
  ConversationListDto,
  ConversationMemberDto,
  ConversationMessageDto,
  ConversationMessagesDto,
  ConversationPartyDto,
  ConversationSummaryDto,
  CreateConversationAttachmentDto,
  SendConversationMessageDto,
  StartConversationDto,
  StartConversationResultDto,
} from '@aibrains/shared-types'
import { apiGet, apiPost, type RoleContext } from '../index'

export type Conversation = ConversationSummaryDto
export type ConversationMember = ConversationMemberDto
export type ConversationMessage = ConversationMessageDto
export type ConversationParty = ConversationPartyDto
export type ConversationTranscript = ConversationMessagesDto
export type ConversationPage = ConversationListDto
export type AttachmentUpload = ConversationAttachmentUploadDto
export type AttachmentDownload = ConversationAttachmentDownloadDto

export type StartConversationInput = Omit<StartConversationDto, 'schoolId'>
export type SendConversationInput = Omit<SendConversationMessageDto, 'schoolId'>
export type AnnounceAttachmentInput = Omit<CreateConversationAttachmentDto, 'schoolId'>

export const conversationKeys = {
  all: ['conversations'] as const,
  list: (schoolId: string, role: RoleContext) => ['conversations', 'list', schoolId, role] as const,
  messages: (schoolId: string, role: RoleContext, conversationId: string) => ['conversations', 'messages', schoolId, role, conversationId] as const,
  supervised: (schoolId: string) => ['conversations', 'supervised', schoolId] as const,
  supervisedMessages: (schoolId: string, conversationId: string) => ['conversations', 'supervised', schoolId, conversationId] as const,
  attachment: (schoolId: string, conversationId: string, attachmentId: string) => ['conversations', 'attachment', schoolId, conversationId, attachmentId] as const,
}

const as = (roleContext: RoleContext) => ({ meta: { roleContext } })
const STAFF = as('Staff')
const enc = encodeURIComponent
const base = (conversationId?: string) => (conversationId ? `/messages/conversations/${enc(conversationId)}` : '/messages/conversations')

/** One page of the caller's conversations, newest first; pass the returned `cursor` back for the next. */
export function listConversations(schoolId: string, role: RoleContext, cursor?: string): Promise<ConversationPage> {
  return apiGet<ConversationPage>(base(), { schoolId, ...(cursor ? { cursor } : {}) }, as(role))
}

/** The newest page, or the page of messages numbered below `before`. */
export function getConversationMessages(schoolId: string, role: RoleContext, conversationId: string, before?: number, limit = 50): Promise<ConversationTranscript> {
  return apiGet<ConversationTranscript>(`${base(conversationId)}/messages`, { schoolId, limit, ...(before ? { before } : {}) }, as(role))
}

export function startConversation(schoolId: string, role: RoleContext, input: StartConversationInput): Promise<StartConversationResultDto> {
  return apiPost<StartConversationResultDto, StartConversationDto>(base(), { ...input, schoolId }, as(role))
}

export function sendConversationMessage(schoolId: string, role: RoleContext, conversationId: string, input: SendConversationInput): Promise<ConversationMessage> {
  return apiPost<ConversationMessage, SendConversationMessageDto>(`${base(conversationId)}/messages`, { ...input, schoolId }, as(role))
}

export function markConversationRead(schoolId: string, role: RoleContext, conversationId: string, seq: number): Promise<unknown> {
  return apiPost(`${base(conversationId)}/read`, { schoolId, seq }, as(role))
}

/** Announce a file (PDF, JPEG or PNG, up to 5 MB) before uploading it to the returned address. */
export function announceAttachment(schoolId: string, role: RoleContext, conversationId: string, input: AnnounceAttachmentInput): Promise<AttachmentUpload> {
  return apiPost<AttachmentUpload, CreateConversationAttachmentDto>(`${base(conversationId)}/attachments`, { ...input, schoolId }, as(role))
}

/** A file's scan result; the download address is given only once the file is clean. */
export function getAttachment(schoolId: string, role: RoleContext, conversationId: string, attachmentId: string): Promise<AttachmentDownload> {
  return apiGet<AttachmentDownload>(`${base(conversationId)}/attachments/${enc(attachmentId)}`, { schoolId }, as(role))
}

/** The school's family and student conversations, for its leaders. Never part of a leader's own list. */
export function listSupervisedConversations(schoolId: string, cursor?: string): Promise<ConversationPage> {
  return apiGet<ConversationPage>(`${base()}/supervised`, { schoolId, ...(cursor ? { cursor } : {}) }, STAFF)
}

/** Read only. Opening it marks nothing read for the people in the thread. */
export function getSupervisedMessages(schoolId: string, conversationId: string, before?: number, limit = 50): Promise<ConversationTranscript> {
  return apiGet<ConversationTranscript>(`${base()}/supervised/${enc(conversationId)}/messages`, { schoolId, limit, ...(before ? { before } : {}) }, STAFF)
}
