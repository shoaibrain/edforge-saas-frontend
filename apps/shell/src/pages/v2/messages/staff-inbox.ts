/**
 * The staff inbox beside the system messages, as one "From the school" list.
 * The server keeps them apart; a person looking for an alert shouldn't have to.
 */
import type { MessageInboxItemDto } from '@aibrains/shared-types'
import type { ReadState, SchoolMessage } from '@edforge/api-client/hooks'

export const NIGHT_PAGE = '/people/residence/night-attendance'

/** The night alert carries no link, so it is told by the server's own subject. */
function linkOf({ subject, body }: MessageInboxItemDto): string | undefined {
  if (!subject.startsWith('Absent at night roll call')) return undefined
  const night = /\d{4}-\d{2}-\d{2}/.exec(body)?.[0]
  return night ? `${NIGHT_PAGE}?night=${night}` : NIGHT_PAGE
}

export function asNote(item: MessageInboxItemDto): SchoolMessage {
  const link = linkOf(item)
  // No read mark is kept for these, so they are never counted as unread.
  return { sendId: item.sendId, title: item.subject, body: item.body, deliveredAt: item.sentAt, readAt: item.sentAt, ...(link && { link }) } as SchoolMessage
}

export const newestFirst = (notes: readonly SchoolMessage[]): SchoolMessage[] => [...notes].sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt))

/** One state for the two reads. A failed one is never shown as an empty or partial list. */
export function schoolState(system: ReadState | null, staff: ReadState | null, rows: number): ReadState {
  const states = [system, staff]
  if (states.includes('loading')) return 'loading'
  if (states.includes('failed') || states.includes('missing')) return 'failed'
  if (rows > 0) return 'ready'
  return system ?? staff ?? 'ready'
}
