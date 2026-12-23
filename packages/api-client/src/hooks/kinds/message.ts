/**
 * Message: conversations between people at the school. The server decides who
 * may write to whom. A send names its own `clientMessageId`, so a retry can't
 * send it twice.
 */
import type {
  AbsenceTemplateDto,
  ConversationAttachmentDownloadDto,
  ConversationAttachmentUploadDto,
  ConversationMessageDto,
  MarkWhatsappDto,
  SendAbsenceTextDto,
  SendConversationMessageDto,
  StartConversationResultDto,
  UpdateAbsenceTemplateDto,
} from '@aibrains/shared-types'
import { apiGet, apiPost, apiPut } from '../../index'
import { given, metaFor, seg, SLOW_MS, useKindPages, useKindRead, useKindWrite, withSchool, type Access, type Id, type ListPage } from './read'
import { store } from './store'
import type { AbsenceNoteQueue, AbsenceNotesSent, Conversation, ConversationPage, FirstMessage, MessageFile, MessageThumbnail } from './unpublished'

const BASE = '/messages/conversations'
const ABSENCE = '/messages/guardians/absence'
const quiet = metaFor()

export const messageKeys = {
  list: (schoolId: Id) => ['conversations', 'list', schoolId] as const,
  supervised: (schoolId: Id) => ['conversations', 'supervised', schoolId] as const,
  messages: (schoolId: Id, conversationId: Id, before?: number) => ['conversations', 'messages', schoolId, conversationId, before ?? null] as const,
  supervisedMessages: (schoolId: Id, conversationId: Id, before?: number) => ['conversations', 'supervised-messages', schoolId, conversationId, before ?? null] as const,
  file: (schoolId: Id, conversationId: Id, attachmentId: Id, part: 'file' | 'thumbnail') => ['conversations', 'file', schoolId, conversationId ?? null, attachmentId, part] as const,
  textQueue: (schoolId: Id) => ['whatsapp-queue', schoolId] as const,
  absenceTemplate: (schoolId: Id) => ['absence-notes', schoolId, 'template'] as const,
  absenceNotes: (schoolId: Id, sendId: Id) => ['absence-notes', schoolId, 'sent', sendId] as const,
}

const touched = [['conversations']]

async function conversationPage(path: string, schoolId: Id, cursor: string | undefined): Promise<ListPage<Conversation>> {
  const page = await apiGet<{ items: Conversation[]; cursor?: string }>(path, given({ schoolId, cursor }), quiet)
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
    fetch: () => apiGet<ConversationPage>(path, { schoolId, ...(before ? { before } : {}) }, quiet),
    ready: !!schoolId && !!conversationId, feature: 'acadConversations', canRead, staleTime: 0,
  })
}

/** Starts a conversation. The server refuses files on it until its next release. */
export function useStartConversation(schoolId: Id) {
  return useKindWrite((body: FirstMessage) => apiPost<StartConversationResultDto>(BASE, { ...body, schoolId }, quiet), touched)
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

// ── The office's inbox ──────────────────────────────────────────────────────

/**
 * Gives a family's conversation to someone in the office, or to the person
 * themselves with no `staffId`. `version` is `office.version` as last read: when
 * someone else was first, the server refuses with `CONVERSATION_VERSION_CONFLICT`.
 * Offer this only on a conversation that has `office`.
 */
export function useAssignConversation(schoolId: Id) {
  return useKindWrite(
    ({ conversationId, ...body }: { conversationId: string; staffId?: string; version: number }) => apiPost<Conversation>(`${BASE}/${seg(conversationId)}/assign`, { ...body, schoolId }, quiet),
    touched,
  )
}

/** Closes a family's conversation for the office. The family's next message opens it again. */
export function useCloseConversation(schoolId: Id) {
  return useKindWrite(
    ({ conversationId, version }: { conversationId: string; version: number }) => apiPost<Conversation>(`${BASE}/${seg(conversationId)}/close`, { schoolId, version }, quiet),
    touched,
  )
}

// ── Files ───────────────────────────────────────────────────────────────────

const filesOf = (conversationId: Id) => (conversationId ? `${BASE}/${seg(conversationId)}/attachments` : `${BASE}/draft-attachments`)

/**
 * Uploads a PDF, JPEG or PNG of up to 5 MB and gives the id a message names it
 * by. `conversationId` is null for the first message of a new conversation,
 * which the server takes from its next release.
 */
export function useUploadMessageFile(schoolId: Id, conversationId: string | null) {
  return useKindWrite(async (file: File) => {
    const { attachmentId, uploadUrl } = await apiPost<ConversationAttachmentUploadDto>(filesOf(conversationId), { schoolId, fileName: file.name, fileType: file.type, fileSize: file.size }, quiet)
    await store(uploadUrl, file)
    return attachmentId
  }, [])
}

/** A file and its safety check. `downloadUrl` is there once `scan` is clean, and lasts a few minutes. */
export function useMessageFile(schoolId: Id, conversationId: string | null, attachmentId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.file(schoolId, conversationId, attachmentId, 'file'),
    fetch: () => apiGet<ConversationAttachmentDownloadDto & MessageFile>(`${filesOf(conversationId)}/${seg(attachmentId ?? '')}`, { schoolId }, quiet),
    ready: !!schoolId && !!attachmentId, feature: ['acadConversations', 'acadMessageAttachments'], canRead, staleTime: 0, awaitsRelease: conversationId === null,
  })
}

/** An image's small copy. Ask only for a file whose `thumbnail` is true. */
export function useMessageThumbnail(schoolId: Id, conversationId: Id, attachmentId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.file(schoolId, conversationId, attachmentId, 'thumbnail'),
    fetch: () => apiGet<MessageThumbnail>(`${filesOf(conversationId)}/${seg(attachmentId ?? '')}/thumbnail`, { schoolId }, quiet),
    ready: !!schoolId && !!conversationId && !!attachmentId, feature: ['acadConversations', 'acadMessageAttachments'], canRead, staleTime: SLOW_MS, awaitsRelease: true,
  })
}

// ── Absence notes ───────────────────────────────────────────────────────────

/** The school's approved note. `missing` until someone writes and approves one. */
export function useAbsenceNoteTemplate(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.absenceTemplate(schoolId),
    fetch: () => apiGet<AbsenceTemplateDto>(`${ABSENCE}/template`, { schoolId }, quiet),
    ready: !!schoolId, feature: 'acadAbsenceTexts', canRead, staleTime: SLOW_MS,
  })
}

/** Saves the note. Saving it is approving it. */
export function useSaveAbsenceNoteTemplate(schoolId: Id) {
  return useKindWrite((body: UpdateAbsenceTemplateDto) => apiPut<AbsenceTemplateDto>(withSchool(`${ABSENCE}/template`, schoolId ?? ''), body, quiet), [messageKeys.absenceTemplate(schoolId)])
}

type AbsentStudents = Pick<SendAbsenceTextDto, 'date' | 'studentIds'>

/**
 * Asks who is still absent, without sending or keeping anything. Leave out a
 * student whose reason is `not_absent` or, from the server's next release,
 * `register_not_final`: their attendance for the day isn't finished. `status`
 * and `counts` are about text messages, which EdForge doesn't send: never show them.
 */
export function useCheckAbsenceNotes(schoolId: Id) {
  return useKindWrite((students: AbsentStudents) => apiPost<AbsenceNotesSent>(ABSENCE, { ...students, schoolId, dryRun: true, whatsapp: true }, quiet), [])
}

/** Puts the families of absent students on the queue. Sending the same `requestId` again queues nobody twice. */
export function useQueueAbsenceNotes(schoolId: Id) {
  return useKindWrite((students: AbsentStudents & { requestId: string }) => apiPost<AbsenceNotesSent>(ABSENCE, { ...students, schoolId, whatsapp: true }, quiet), [messageKeys.textQueue(schoolId)])
}

/** One round of absence notes. A teacher gets only their own students. */
export function useAbsenceNotes(schoolId: Id, sendId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.absenceNotes(schoolId, sendId),
    fetch: () => apiGet<AbsenceNotesSent>(`${ABSENCE}/${seg(sendId ?? '')}`, { schoolId }, quiet),
    ready: !!schoolId && !!sendId, feature: 'acadAbsenceTexts', canRead,
  })
}

/**
 * Absence note: the queue staff work through, one family at a time, each with
 * a message ready to send from their own phone. The office sends, leaders look,
 * and a teacher sees their own students, from the server's next release; until
 * then it asks for the right to edit students.
 */
export function useAbsenceNoteQueue(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.textQueue(schoolId),
    fetch: () => apiGet<AbsenceNoteQueue>('/messages/whatsapp/queue', { schoolId }, quiet),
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
