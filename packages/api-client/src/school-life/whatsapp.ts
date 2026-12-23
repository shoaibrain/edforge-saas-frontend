/**
 * The WhatsApp tap queue (acadWhatsappQueue, #1798): staff open one family's
 * chat with the school's approved text already filled in, and the guardian's
 * own phone does the rest. EdForge only ever knows that a person opened the
 * chat or skipped the family, never that a note arrived, so nothing here
 * says "delivered". There is no SMS. A family that can't be messaged comes
 * with a `blockedReason` and no link.
 * Shapes: @aibrains/shared-types 0.127.0 `messaging.schema`.
 */
import type { MarkWhatsappDto, WhatsappQueueDto, WhatsappQueueItemDto } from '@aibrains/shared-types'
import { apiGet, apiPost } from '../index'

export type WhatsappQueue = WhatsappQueueDto
export type WhatsappQueueItem = WhatsappQueueItemDto
export type WhatsappMark = Omit<MarkWhatsappDto, 'schoolId'>

export const whatsappKeys = {
  all: ['whatsapp'] as const,
  queue: (schoolId: string) => ['whatsapp', 'queue', schoolId] as const,
}

const STAFF = { meta: { roleContext: 'Staff' as const } }

/** The next families to message, at most 25 at a time, and how many wait in all. */
export function getWhatsappQueue(schoolId: string, limit?: number): Promise<WhatsappQueue> {
  return apiGet<WhatsappQueue>('/messages/whatsapp/queue', { schoolId, ...(limit ? { limit } : {}) }, STAFF)
}

/** `opened`: the person opened the chat. `skipped`: they chose not to message this family. */
export function markWhatsapp(schoolId: string, mark: WhatsappMark): Promise<unknown> {
  return apiPost<unknown, MarkWhatsappDto>('/messages/whatsapp/queue/mark', { ...mark, schoolId }, STAFF)
}

/** The mark for an item as the queue returned it. */
export function markOf(item: Pick<WhatsappQueueItem, 'sendId' | 'party' | 'queuedAt'>, status: WhatsappMark['status']): WhatsappMark {
  return { sendId: item.sendId, party: item.party, queuedAt: item.queuedAt, status }
}
