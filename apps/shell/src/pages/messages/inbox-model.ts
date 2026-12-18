/**
 * The inbox as a day-by-day timeline (gap 1, "Messages from the school"):
 * notes grouped under the school's day they arrived, newest day first, and
 * what each note's link points to inside EdForge. The server's links are its
 * own paths; only the ones with a screen here become a button.
 */
import { addIsoDays, schoolDayOf } from '@edforge/date-utils'
import type { SystemNote } from '@edforge/api-client/school-life'

export interface NoteDay {
  /** The school's day, YYYY-MM-DD. */
  day: string
  notes: SystemNote[]
}

export type DayName = 'today' | 'yesterday' | 'other'

export function groupByDay(notes: readonly SystemNote[], timeZone?: string | null): NoteDay[] {
  const days: NoteDay[] = []
  const at = new Map<string, NoteDay>()
  const sorted = [...notes].sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt))
  for (const note of sorted) {
    const day = schoolDayOf(note.deliveredAt, timeZone) ?? note.deliveredAt.slice(0, 10)
    let group = at.get(day)
    if (!group) {
      group = { day, notes: [] }
      at.set(day, group)
      days.push(group)
    }
    group.notes.push(note)
  }
  return days
}

export function dayName(day: string, today: string): DayName {
  if (day === today) return 'today'
  if (day === addIsoDays(today, -1)) return 'yesterday'
  return 'other'
}

export const isUnread = (note: SystemNote) => !note.readAt

/** One key per delivery: the same send can reach a person twice (two roles), each with its own time. */
export const noteKey = (note: Pick<SystemNote, 'sendId' | 'deliveredAt'>) => `${note.sendId}:${note.deliveredAt}`

export type NoteLink =
  /** A child's bus today (bus alerts): drawn in the note as the morning's stop line. */
  | { kind: 'bus'; studentId: string }
  /** A staff or family conversation: opens it. */
  | { kind: 'conversation'; conversationId: string; to: string }
  /** A path with no screen here (a notice, a server path): the note's words are the whole message. */
  | { kind: 'none' }

const BUS = /^\/(?:academics\/)?transport\/students\/([0-9a-f-]{36})\/bus\/?$/i
const CONVERSATION = /^\/messages\/(?:conversations\/)?([0-9a-f-]{36})\/?$/i

export function linkOf(note: Pick<SystemNote, 'link'>): NoteLink {
  const link = note.link?.trim()
  if (!link) return { kind: 'none' }
  const bus = BUS.exec(link)
  if (bus) return { kind: 'bus', studentId: bus[1] }
  const conversation = CONVERSATION.exec(link)
  if (conversation) return { kind: 'conversation', conversationId: conversation[1], to: `/messages/conversations/${conversation[1]}` }
  return { kind: 'none' }
}

/** The child a note is about, when its link names one (bus notes); the inbox carries no studentId yet (#2200 Q23). */
export function studentOf(note: Pick<SystemNote, 'link'>): string | null {
  const link = linkOf(note)
  return link.kind === 'bus' ? link.studentId : null
}

/** A note has more to show when opened: a stop line or a screen to go to. */
export const opens = (note: Pick<SystemNote, 'link'>) => linkOf(note).kind !== 'none'

/** The letters a school's monogram carries. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}
