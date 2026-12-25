/**
 * The Messages place (DR-072 merge 3): who a message is from decides its
 * segment, and the role a person acts in decides which segments they have.
 */
import type { ConversationPartyDto as ConversationParty } from '@aibrains/shared-types'
import type { Conversation } from '@edforge/api-client/hooks'

export type MessagesPersona =
  | 'admin'
  | 'principal'
  | 'vice-principal'
  | 'teacher'
  | 'staff'
  | 'accountant'
  | 'nurse'
  | 'counselor'
  | 'warden'
  | 'parent'
  | 'student'

export type Segment = 'school' | 'teachers' | 'office' | 'families' | 'colleagues'

/** In each person's own order: the first is where Messages opens. */
const SEGMENTS: Readonly<Record<MessagesPersona, readonly Segment[]>> = {
  parent: ['school', 'teachers', 'office'],
  student: ['school', 'teachers'],
  teacher: ['families', 'colleagues', 'school'],
  staff: ['office', 'colleagues', 'school'],
  principal: ['colleagues', 'office'],
  'vice-principal': ['colleagues', 'office'],
  admin: ['office'],
  accountant: ['colleagues'],
  nurse: ['colleagues'],
  counselor: ['colleagues'],
  warden: ['colleagues'],
}

/** A student has Office only while the school takes their messages, or once they have written to it. */
export function segmentsFor(persona: MessagesPersona, studentOffice = false): readonly Segment[] {
  return persona === 'student' && studentOffice ? [...SEGMENTS.student, 'office'] : SEGMENTS[persona]
}

/** A choice of one is no choice: one segment draws no control. */
export const showsSegmentControl = (persona: MessagesPersona): boolean => SEGMENTS[persona].length > 1

/** The segment a person lands on, or their second one when asked for it; never one they don't have. */
export function openingSegment(persona: MessagesPersona, asked?: string | null, studentOffice = false): Segment {
  const own = segmentsFor(persona, studentOffice)
  return own.find((s) => s === asked) ?? own[0]!
}

const FAMILY_SIDE = new Set<ConversationParty['kind']>(['guardian', 'student'])

/**
 * Which segment a conversation sits in for the person looking. Office threads
 * are Office for both sides. A thread about a child is Families for the staff
 * member and Teachers for the family or student. Staff-only threads are
 * Colleagues. A thread the person's segments don't hold is not shown (null).
 */
export function segmentOf(c: Pick<Conversation, 'members' | 'studentId'>, persona: MessagesPersona): Segment | null {
  const kinds = new Set(c.members.map((m) => m.party.kind))
  const own = segmentsFor(persona, true)
  const family = persona === 'parent' || persona === 'student'
  let seg: Segment
  if (kinds.has('office')) seg = 'office'
  else if (c.studentId || [...kinds].some((k) => FAMILY_SIDE.has(k))) seg = family ? 'teachers' : 'families'
  else seg = family ? 'teachers' : 'colleagues'
  return own.includes(seg) ? seg : null
}

export interface SegmentLists<T> {
  bySegment: Record<Segment, T[]>
  unread: Record<Segment, number>
}

const emptyBy = <V>(make: () => V): Record<Segment, V> => ({ school: make(), teachers: make(), office: make(), families: make(), colleagues: make() })

/** The person's conversations sorted into their segments, newest first, with each segment's unread count. */
export function sortIntoSegments(conversations: readonly Conversation[], persona: MessagesPersona): SegmentLists<Conversation> {
  const bySegment = emptyBy<Conversation[]>(() => [])
  const unread = emptyBy(() => 0)
  const seen = new Set<string>()
  for (const c of [...conversations].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))) {
    if (seen.has(c.conversationId)) continue
    seen.add(c.conversationId)
    const seg = segmentOf(c, persona)
    if (!seg) continue
    bySegment[seg].push(c)
    // The segment counts conversations with something unread, not the messages in them (C-4).
    if (c.unread > 0) unread[seg] += 1
  }
  return { bySegment, unread }
}

/** School notes are one-way: no reply field. A read-only member (a guardian watching) gets none either. */
export function canReply(segment: Segment, c?: Pick<Conversation, 'readOnly'>): boolean {
  return segment !== 'school' && !c?.readOnly
}
