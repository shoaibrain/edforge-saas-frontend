/**
 * The Messages place (DR-072 merge 3): one place, one bar, one count. Who a
 * message is from decides its segment, and the role a person acts in decides
 * which segments they have. Everything a Messages view shows about segments,
 * the count and Supervised comes from here, so no page decides it twice.
 */
import type { Conversation, ConversationParty } from '@edforge/api-client/school-life'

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

export const MESSAGES_PERSONAS = Object.keys(SEGMENTS) as MessagesPersona[]

export function segmentsFor(persona: MessagesPersona): readonly Segment[] {
  return SEGMENTS[persona]
}

/** A choice of one is no choice: one segment draws no control. */
export const showsSegmentControl = (persona: MessagesPersona): boolean => SEGMENTS[persona].length > 1

/** The segment a person lands on, or their second one when asked for it; never one they don't have. */
export function openingSegment(persona: MessagesPersona, asked?: string | null): Segment {
  const own = SEGMENTS[persona]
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
  const own = SEGMENTS[persona]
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
    unread[seg] += Math.max(0, c.unread)
  }
  return { bySegment, unread }
}

/**
 * The one Messages count (C-4): every unread conversation in the person's
 * segments plus their unread notes from the school, the same on every view
 * and in the dock. Supervised threads are never counted: they are not the
 * person's own and come from a different read.
 */
export function messagesTotal(persona: MessagesPersona, conversations: readonly Conversation[], schoolUnread: number): number {
  const { unread } = sortIntoSegments(conversations, persona)
  const own = SEGMENTS[persona]
  return own.reduce((n, s) => n + (s === 'school' ? Math.max(0, schoolUnread) : unread[s]), 0)
}

/** "New conversation" shows only in Colleagues and Families, so only staff ever start one. */
export const canStartIn = (segment: Segment): boolean => segment === 'colleagues' || segment === 'families'

/** School notes are one-way: no reply field. A read-only member (a guardian watching) gets none either. */
export function canReply(segment: Segment, c?: Pick<Conversation, 'readOnly'>): boolean {
  return segment !== 'school' && !c?.readOnly
}

/** Leave is for colleague groups only; a one-to-one thread has no Leave. */
export const canLeave = (segment: Segment, c: Pick<Conversation, 'kind'>): boolean => segment === 'colleagues' && c.kind === 'group'

/** Leaders see the quiet Supervised button at the end of the bar; no one else ever sees it. */
const SUPERVISORS: readonly MessagesPersona[] = ['principal', 'vice-principal', 'admin']
export const canSupervise = (persona: MessagesPersona): boolean => SUPERVISORS.includes(persona)
