/**
 * Messages from the school (acadSystemMessages) and how they reach a device
 * (acadMessagePrefs), #2200 handoff 1.4. One-way notes in an inbox that
 * follows the role the person acts in (guardian, student or staff), the
 * person's push preferences, and the browser's push subscription.
 * Shapes: @aibrains/shared-types 0.126.0 `messaging.schema`.
 */
import type {
  MessagePrefsDto,
  PushKeyDto,
  StudentBusViewDto,
  SystemInboxDto,
  SystemInboxItemDto,
  SystemMessageCategoryDto,
} from '@aibrains/shared-types'
import { apiGet, apiPost, apiPut, type RoleContext } from '../index'

export type SystemNote = SystemInboxItemDto
export type SystemNoteCategory = SystemMessageCategoryDto
export type MessagePrefs = MessagePrefsDto
export type StudentBusView = StudentBusViewDto

export interface PushKeys {
  p256dh: string
  auth: string
}

export const messagesKeys = {
  all: ['messages'] as const,
  inbox: (schoolId: string, role: RoleContext | undefined) => ['messages', 'inbox', schoolId, role ?? null] as const,
  prefs: (schoolId: string, role: RoleContext | undefined) => ['messages', 'prefs', schoolId, role ?? null] as const,
  pushKey: ['messages', 'push-key'] as const,
  studentBus: (schoolId: string, studentId: string) => ['messages', 'student-bus', schoolId, studentId] as const,
}

const meta = (roleContext?: RoleContext) => ({ meta: { roleContext } })
const q = (schoolId: string) => `schoolId=${encodeURIComponent(schoolId)}`

/** One page of the caller's notes, newest first; pass the returned `cursor` back for the next. */
export function listSystemNotes(schoolId: string, cursor?: string, roleContext?: RoleContext): Promise<SystemInboxDto> {
  return apiGet<SystemInboxDto>('/messages/system/inbox', { schoolId, ...(cursor ? { cursor } : {}) }, meta(roleContext))
}

/** A note is named by its `sendId` and the `deliveredAt` the inbox returned for it. */
export function markSystemNoteRead(schoolId: string, note: Pick<SystemNote, 'sendId' | 'deliveredAt'>, roleContext?: RoleContext): Promise<unknown> {
  return apiPost('/messages/system/read', { schoolId, sendId: note.sendId, deliveredAt: note.deliveredAt }, meta(roleContext))
}

export function getMessagePrefs(schoolId: string, roleContext?: RoleContext): Promise<MessagePrefs> {
  return apiGet<MessagePrefs>('/messages/preferences', { schoolId }, meta(roleContext))
}

export function saveMessagePrefs(schoolId: string, prefs: MessagePrefs, roleContext?: RoleContext): Promise<MessagePrefs> {
  return apiPut<MessagePrefs, MessagePrefs & { schoolId: string }>(`/messages/preferences?${q(schoolId)}`, { ...prefs, schoolId }, meta(roleContext))
}

/** The school's public push key (VAPID). A failure means push is unavailable; the inbox still works. */
export function getPushKey(): Promise<PushKeyDto> {
  return apiGet<PushKeyDto>('/messages/push/key', undefined, { meta: { gracefulDegradation: true } })
}

/** At most 5 devices a person; the server answers a sixth with a code the screen explains. */
export function subscribePush(schoolId: string, endpoint: string, keys: PushKeys, roleContext?: RoleContext): Promise<unknown> {
  return apiPost('/messages/push/subscriptions', { schoolId, endpoint, keys }, meta(roleContext))
}

export function unsubscribePush(schoolId: string, endpoint: string, roleContext?: RoleContext): Promise<unknown> {
  return apiPost('/messages/push/unsubscribe', { schoolId, endpoint }, meta(roleContext))
}

/** A child's bus today (acadBusTracking): the route's stops, and when they got on and off. */
export function getStudentBus(schoolId: string, studentId: string, roleContext?: RoleContext): Promise<StudentBusView> {
  return apiGet<StudentBusView>(`/academics/transport/students/${encodeURIComponent(studentId)}/bus`, { schoolId }, meta(roleContext))
}
