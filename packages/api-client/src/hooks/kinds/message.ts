/**
 * Message: conversations between people at the school. The server decides who
 * may write to whom. A send names its own `clientMessageId`, so a retry can't
 * send it twice. Pass `role` for someone who is staff and a parent: they have
 * a separate inbox, and write as a different person, in each.
 */
import type {
  AbsenceTemplateDto,
  AbsenceTextSendDto,
  ConversationAttachmentDownloadDto,
  ConversationAttachmentThumbnailDto,
  ConversationAttachmentUploadDto,
  ConversationMessageDto,
  MessageConsentListDto,
  ConversationMessagesDto,
  ConversationRecipientDto,
  ConversationSummaryDto,
  MarkSystemMessageReadDto,
  MarkWhatsappDto,
  MessageAttachmentDto,
  MessagePrefsDto,
  PushKeyDto,
  SendAbsenceTextDto,
  SendConversationMessageDto,
  StartConversationDto,
  StartConversationResultDto,
  SystemInboxItemDto,
  UpdateAbsenceTemplateDto,
  WhatsappQueueDto,
  MessageInboxDto,
  MessageInboxItemDto,
} from '@aibrains/shared-types'
import { useQueries } from '@tanstack/react-query'
import type { RoleContext } from '../../index'
import { apiGet, apiPost, apiPut } from '../../index'
import { asStaff, FRESH_MS, given, metaFor, seg, SLOW_MS, useKindPages, useKindRead, useKindWrite, withSchool, type Access, type Id, type ListPage } from './read'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { store } from './store'
import type { AbsenceAutoNotice, WhatsappDoneItem } from './unpublished'

export type Conversation = ConversationSummaryDto
export type ConversationPage = ConversationMessagesDto
/** Someone the person may write to. */
export type Recipient = ConversationRecipientDto
/** A message from the school itself. */
export type SchoolMessage = SystemInboxItemDto

const BASE = '/messages/conversations'
const ABSENCE = '/messages/guardians/absence'

export const messageKeys = {
  list: (schoolId: Id, role?: RoleContext) => ['conversations', 'list', schoolId, role ?? null] as const,
  recipients: (schoolId: Id, q: string, role?: RoleContext) => ['message-recipients', schoolId, q, role ?? null] as const,
  supervised: (schoolId: Id) => ['conversations', 'supervised', schoolId] as const,
  messages: (schoolId: Id, conversationId: Id, before?: number, role?: RoleContext) => ['conversations', 'messages', schoolId, conversationId, before ?? null, role ?? null] as const,
  supervisedMessages: (schoolId: Id, conversationId: Id, before?: number) => ['conversations', 'supervised-messages', schoolId, conversationId, before ?? null] as const,
  file: (schoolId: Id, conversationId: Id, attachmentId: Id, part: 'file' | 'thumbnail', role?: RoleContext) => ['conversations', 'file', schoolId, conversationId ?? null, attachmentId, part, role ?? null] as const,
  fromSchool: (schoolId: Id, role?: RoleContext) => ['school-messages', schoolId, role ?? null] as const,
  textQueue: (schoolId: Id) => ['whatsapp-queue', schoolId] as const,
  textConsents: (schoolId: Id, studentId: Id) => ['text-consents', schoolId, studentId] as const,
  staffInbox: (schoolId: Id) => ['message-inbox', schoolId] as const,
  prefs: (schoolId: Id, role?: RoleContext) => ['message-preferences', schoolId, role ?? null] as const,
  pushKey: () => ['message-push-key'] as const,
  absenceTemplate: (schoolId: Id) => ['absence-notes', schoolId, 'template'] as const,
  absenceAuto: (schoolId: Id) => ['absence-notes', schoolId, 'automatic'] as const,
  absenceNotes: (schoolId: Id, sendId: Id) => ['absence-notes', schoolId, 'sent', sendId] as const,
}

const touched = [['conversations']]

async function conversationPage(path: string, schoolId: Id, cursor: string | undefined, meta: ReturnType<typeof metaFor>): Promise<ListPage<Conversation>> {
  const page = await apiGet<{ items: Conversation[]; cursor?: string }>(path, given({ schoolId, cursor }), meta)
  return { items: page.items, hasMore: !!page.cursor, lastEvaluatedKey: page.cursor }
}

/** The person's own conversations, with how many messages they have not read in each. */
export function useConversations(schoolId: Id, { canRead, role }: Access = {}) {
  return useKindPages({
    queryKey: messageKeys.list(schoolId, role),
    fetch: (cursor) => conversationPage(BASE, schoolId, cursor, metaFor(role)),
    ready: !!schoolId, feature: 'acadConversations', canRead,
  })
}

/** Family and student conversations a leader may look over, to read only. */
export function useSupervisedConversations(schoolId: Id, { canRead }: Access = {}) {
  return useKindPages({
    queryKey: messageKeys.supervised(schoolId),
    fetch: (cursor) => conversationPage(`${BASE}/supervised`, schoolId, cursor, asStaff),
    ready: !!schoolId, feature: 'acadConversations', canRead,
  })
}

/** Messages, newest page first. `nextBefore` in the answer asks for the older page. */
export function useConversationMessages(schoolId: Id, conversationId: Id, { before, supervised = false, canRead, role }: Access & { before?: number; supervised?: boolean } = {}) {
  const path = `${BASE}/${supervised ? 'supervised/' : ''}${seg(conversationId ?? '')}/messages`
  return useKindRead({
    queryKey: supervised ? messageKeys.supervisedMessages(schoolId, conversationId, before) : messageKeys.messages(schoolId, conversationId, before, role),
    fetch: () => apiGet<ConversationPage>(path, { schoolId, ...(before ? { before } : {}) }, supervised ? asStaff : metaFor(role)),
    ready: !!schoolId && !!conversationId, feature: 'acadConversations', canRead, staleTime: 0,
  })
}

/** Starts a conversation. The server refuses files on it until its next release. */
export function useStartConversation(schoolId: Id, role?: RoleContext) {
  return useKindWrite((body: Omit<StartConversationDto, 'schoolId'>) => apiPost<StartConversationResultDto>(BASE, { ...body, schoolId }, metaFor(role)), touched)
}

export function useSendMessage(schoolId: Id, conversationId: Id, role?: RoleContext) {
  return useKindWrite(
    (body: Omit<SendConversationMessageDto, 'schoolId'>) => apiPost<ConversationMessageDto>(`${BASE}/${seg(conversationId ?? '')}/messages`, { ...body, schoolId }, metaFor(role)),
    touched,
  )
}

/** Marks everything up to message number `seq` as read. */
export function useMarkConversationRead(schoolId: Id, conversationId: Id, role?: RoleContext) {
  return useKindWrite((seq: number) => apiPost<{ read: true }>(`${BASE}/${seg(conversationId ?? '')}/read`, { schoolId, seq }, metaFor(role)), touched)
}

/** Stops or starts alerts for this person alone. The office's shared conversations can't be muted. */
export function useMuteConversation(schoolId: Id, role?: RoleContext) {
  return useKindWrite(
    ({ conversationId, muted }: { conversationId: string; muted: boolean }) => apiPost<Conversation>(`${BASE}/${seg(conversationId)}/mute`, { schoolId, muted }, metaFor(role)),
    touched,
  )
}

/** Leaves a group of colleagues, the only kind a person can leave. The others see that they left. */
export function useLeaveConversation(schoolId: Id) {
  return useKindWrite((conversationId: string) => apiPost<{ left: true; conversationId: string }>(`${BASE}/${seg(conversationId)}/leave`, { schoolId }, asStaff), touched)
}

/** Who the person may write to, by name. `q` matches the start of any part of a name. */
export function useRecipients(schoolId: Id, { q = '', canRead, role }: Access & { q?: string } = {}) {
  const asked = q.trim()
  return useKindPages<Recipient>({
    queryKey: messageKeys.recipients(schoolId, asked, role),
    fetch: async (cursor) => {
      const page = await apiGet<{ items: Recipient[]; cursor?: string; partial?: true }>(`${BASE}/recipients`, given({ schoolId, q: asked, cursor }), metaFor(role))
      return { items: page.items, hasMore: !!page.cursor, lastEvaluatedKey: page.cursor, partial: page.partial }
    },
    ready: !!schoolId, feature: 'acadConversations', canRead, awaitsRelease: true,
  })
}

// ── From the school ─────────────────────────────────────────────────────────

/** What the school sent this person: alerts, reminders and notices, newest first. Nobody can answer one. */
export function useSchoolMessages(schoolId: Id, { canRead, role }: Access = {}) {
  return useKindPages<SchoolMessage>({
    queryKey: messageKeys.fromSchool(schoolId, role),
    fetch: async (cursor) => {
      const page = await apiGet<{ items: SchoolMessage[]; cursor?: string }>('/messages/system/inbox', given({ schoolId, cursor }), metaFor(role))
      return { items: page.items, hasMore: !!page.cursor, lastEvaluatedKey: page.cursor }
    },
    ready: !!schoolId, feature: 'acadSystemMessages', canRead,
  })
}

/**
 * What was written to this staff member: staff messages, reminders and alerts.
 * Another store than the system inbox above, with no read mark.
 */
export function useStaffInbox(schoolId: Id, { canRead }: Access = {}) {
  return useKindPages<MessageInboxItemDto>({
    queryKey: messageKeys.staffInbox(schoolId),
    fetch: async (cursor) => {
      const page = await apiGet<MessageInboxDto>('/messages/inbox', given({ schoolId, cursor }), metaFor('Staff'))
      return { items: page.items, hasMore: !!page.lastEvaluatedKey, lastEvaluatedKey: page.lastEvaluatedKey }
    },
    ready: !!schoolId, canRead,
  })
}

/** Marks one message read. It is named by both `sendId` and `deliveredAt`, as the inbox gave them. */
export function useMarkSchoolMessageRead(schoolId: Id, role?: RoleContext) {
  return useKindWrite(
    ({ sendId, deliveredAt }: Omit<MarkSystemMessageReadDto, 'schoolId'>) => apiPost<{ read: true }>('/messages/system/read', { schoolId, sendId, deliveredAt }, metaFor(role)),
    [messageKeys.fromSchool(schoolId, role)],
  )
}

// ── What may reach a person's devices ───────────────────────────────────────

/** What this person lets reach their devices, in the role they act in. */
export function useMessagePrefs(schoolId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.prefs(schoolId, role),
    fetch: () => apiGet<MessagePrefsDto>('/messages/preferences', { schoolId }, metaFor(role)),
    ready: !!schoolId, feature: 'acadMessagePrefs', canRead,
  })
}

/** Saves the whole answer. It shows at once and goes back if the server does not take it. */
export function useSaveMessagePrefs(schoolId: Id, role?: RoleContext) {
  const client = useQueryClient()
  const key = messageKeys.prefs(schoolId, role)
  return useMutation({
    mutationFn: (next: MessagePrefsDto) => apiPut<MessagePrefsDto>('/messages/preferences', { ...next, schoolId }, metaFor(role)),
    onMutate: async (next) => {
      await client.cancelQueries({ queryKey: key })
      const before = client.getQueryData<MessagePrefsDto>(key)
      client.setQueryData(key, next)
      return { before }
    },
    onError: (_error, _next, context) => client.setQueryData(key, context?.before),
    onSuccess: (saved) => client.setQueryData(key, saved),
  })
}

/** The key a browser subscribes with. `failed` means push can't be set up just now. */
export function usePushKey({ canRead }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.pushKey(),
    fetch: () => apiGet<PushKeyDto>('/messages/push/key', undefined, asStaff),
    ready: true, feature: 'acadMessagePrefs', canRead, staleTime: SLOW_MS,
  })
}

export interface PushDeviceKeys {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

/** Puts this device on the person's list. The server keeps at most five. */
export function subscribePushDevice(schoolId: string, device: PushDeviceKeys, role?: RoleContext) {
  return apiPost<{ subscribed: true }>('/messages/push/subscriptions', { schoolId, ...device }, metaFor(role))
}

export function unsubscribePushDevice(schoolId: string, endpoint: string, role?: RoleContext) {
  return apiPost<{ unsubscribed: true }>('/messages/push/unsubscribe', { schoolId, endpoint }, metaFor(role))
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
    ({ conversationId, ...body }: { conversationId: string; staffId?: string; version: number }) => apiPost<Conversation>(`${BASE}/${seg(conversationId)}/assign`, { ...body, schoolId }, asStaff),
    touched,
  )
}

/** Closes a family's conversation for the office. The family's next message opens it again. */
export function useCloseConversation(schoolId: Id) {
  return useKindWrite(
    ({ conversationId, version }: { conversationId: string; version: number }) => apiPost<Conversation>(`${BASE}/${seg(conversationId)}/close`, { schoolId, version }, asStaff),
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
export function useUploadMessageFile(schoolId: Id, conversationId: string | null, role?: RoleContext) {
  return useKindWrite(async (file: File) => {
    const { attachmentId, uploadUrl } = await apiPost<ConversationAttachmentUploadDto>(filesOf(conversationId), { schoolId, fileName: file.name, fileType: file.type, fileSize: file.size }, metaFor(role))
    await store(uploadUrl, file)
    return attachmentId
  }, [])
}

/** A file and its safety check. `downloadUrl` is there once `scan` is clean, and lasts a few minutes. */
export function useMessageFile(schoolId: Id, conversationId: string | null, attachmentId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.file(schoolId, conversationId, attachmentId, 'file', role),
    fetch: () => apiGet<ConversationAttachmentDownloadDto & MessageAttachmentDto>(`${filesOf(conversationId)}/${seg(attachmentId ?? '')}`, { schoolId }, metaFor(role)),
    ready: !!schoolId && !!attachmentId, feature: ['acadConversations', 'acadMessageAttachments'], canRead, staleTime: 0, awaitsRelease: conversationId === null,
  })
}

/** An image's small copy. Ask only for a file whose `thumbnail` is true. */
export function useMessageThumbnail(schoolId: Id, conversationId: Id, attachmentId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.file(schoolId, conversationId, attachmentId, 'thumbnail', role),
    fetch: () => apiGet<ConversationAttachmentThumbnailDto>(`${filesOf(conversationId)}/${seg(attachmentId ?? '')}/thumbnail`, { schoolId }, metaFor(role)),
    ready: !!schoolId && !!conversationId && !!attachmentId, feature: ['acadConversations', 'acadMessageAttachments'], canRead, staleTime: SLOW_MS, awaitsRelease: true,
  })
}

// ── Absence notes ───────────────────────────────────────────────────────────

/** The school's approved note. `missing` until someone writes and approves one. */
export function useAbsenceNoteTemplate(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.absenceTemplate(schoolId),
    fetch: () => apiGet<AbsenceTemplateDto>(`${ABSENCE}/template`, { schoolId }, asStaff),
    ready: !!schoolId, feature: 'acadAbsenceTexts', canRead, staleTime: SLOW_MS,
  })
}

/** Saves the note. Saving it is approving it. */
export function useSaveAbsenceNoteTemplate(schoolId: Id) {
  return useKindWrite((body: UpdateAbsenceTemplateDto) => apiPut<AbsenceTemplateDto>(withSchool(`${ABSENCE}/template`, schoolId ?? ''), body, asStaff), [messageKeys.absenceTemplate(schoolId)])
}

type AbsentStudents = Pick<SendAbsenceTextDto, 'date' | 'studentIds'>

/**
 * Asks who is still absent, without sending or keeping anything. Leave out a
 * student whose reason is `not_absent` or, from the server's next release,
 * `register_not_final`: their attendance for the day isn't finished. `status`
 * and `counts` are about text messages, which EdForge doesn't send: never show them.
 */
export function useCheckAbsenceNotes(schoolId: Id) {
  return useKindWrite((students: AbsentStudents) => apiPost<AbsenceTextSendDto>(ABSENCE, { ...students, schoolId, dryRun: true, whatsapp: true }, asStaff), [])
}

/**
 * Each student's recorded consents to texts, by channel. The dry run above only
 * knows SMS consent; the text queue goes by the `whatsapp` rows. A student is
 * missing from the map until their read answers.
 */
export function useTextConsents(schoolId: Id, studentIds: readonly string[]) {
  return useQueries({
    queries: studentIds.map((studentId) => ({
      queryKey: messageKeys.textConsents(schoolId, studentId),
      queryFn: () => apiGet<MessageConsentListDto>('/messages/consents', { schoolId, studentId }, asStaff),
      enabled: !!schoolId,
      staleTime: FRESH_MS,
    })),
    combine: (results) => ({
      byStudent: new Map(results.flatMap((r, i) => (r.data ? [[studentIds[i]!, r.data.items] as const] : []))),
      failed: results.some((r) => r.isError && !r.data),
      refetch: () => results.forEach((r) => r.isError && void r.refetch()),
    }),
  })
}

/** Puts the families of absent students on the queue. Sending the same `requestId` again queues nobody twice. */
export function useQueueAbsenceNotes(schoolId: Id) {
  return useKindWrite((students: AbsentStudents & { requestId: string }) => apiPost<AbsenceTextSendDto>(ABSENCE, { ...students, schoolId, whatsapp: true }, asStaff), [messageKeys.textQueue(schoolId)])
}

/** One round of absence notes. A teacher gets only their own students. */
export function useAbsenceNotes(schoolId: Id, sendId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.absenceNotes(schoolId, sendId),
    fetch: () => apiGet<AbsenceTextSendDto>(`${ABSENCE}/${seg(sendId ?? '')}`, { schoolId }, asStaff),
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
    fetch: () => apiGet<WhatsappQueueDto>('/messages/whatsapp/queue', { schoolId, limit: 25 }, asStaff),
    ready: !!schoolId, feature: 'acadWhatsappQueue', canRead,
  })
}

/** The families already opened or skipped today, newest first. All of them, so the count is the day's. */
export function useAbsenceNoteDone(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: [...messageKeys.textQueue(schoolId), 'done'],
    fetch: async () => {
      const items: WhatsappDoneItem[] = []
      let cursor: string | undefined
      do {
        const page = await apiGet<{ items: WhatsappDoneItem[]; nextCursor?: string }>('/messages/whatsapp/queue/done', { schoolId, ...given({ cursor }) }, asStaff)
        items.push(...page.items)
        cursor = page.nextCursor
      } while (cursor)
      return items
    },
    ready: !!schoolId, feature: 'acadWhatsappQueue', canRead, awaitsRelease: true,
  })
}

/** What was done with one family: the chat was opened, or they were skipped. Never "delivered". */
export function useMarkAbsenceNote(schoolId: Id) {
  return useKindWrite(
    (body: Omit<MarkWhatsappDto, 'schoolId'>) => apiPost<{ status: 'opened' | 'skipped'; alreadyDone: boolean }>('/messages/whatsapp/queue/mark', { ...body, schoolId }, asStaff),
    [messageKeys.textQueue(schoolId)],
  )
}

/** Whether, and when, families hear of an absence without anyone sending it. Anyone who takes attendance may ask. */
export function useAbsenceAutoNotice(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: messageKeys.absenceAuto(schoolId),
    fetch: () => apiGet<AbsenceAutoNotice>('/messages/absence-notices/settings', { schoolId }, asStaff),
    ready: !!schoolId, feature: 'acadSystemMessages', canRead, staleTime: SLOW_MS, awaitsRelease: true,
  })
}

export function useSaveAbsenceAutoNotice(schoolId: Id) {
  return useKindWrite(
    (body: Pick<AbsenceAutoNotice, 'enabled' | 'sendAt'>) => apiPut<AbsenceAutoNotice>(withSchool('/messages/absence-notices/settings', schoolId ?? ''), body, asStaff),
    [messageKeys.absenceAuto(schoolId)],
  )
}
