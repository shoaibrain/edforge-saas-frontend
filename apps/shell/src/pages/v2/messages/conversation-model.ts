/**
 * A conversation as the page reads it: who is in it, how it is named for the
 * person looking, the transcript by school day, and where each member has
 * read up to (read faces, never ticks).
 */
import { schoolDayOf } from '@edforge/date-utils'
import type { ConversationPartyDto as ConversationParty } from '@aibrains/shared-types'
import type { Conversation, ConversationPage } from '@edforge/api-client/hooks'

type ConversationMessage = ConversationPage['items'][number]
type ConversationTranscript = ConversationPage

export const partyKey = (p: ConversationParty) => `${p.kind}:${p.id}`

export interface Person {
  party: ConversationParty
  name: string
}

/** Everyone but the person looking. A member with no stored name reads as "Someone", never as an id. */
export function others(c: Pick<Conversation, 'members'>, me: string, someone: string): Person[] {
  return c.members.filter((m) => partyKey(m.party) !== me).map((m) => ({ party: m.party, name: m.label?.trim() || someone }))
}

export function titleOf(c: Conversation, me: string, someone: string): string {
  if (c.kind === 'group' && c.title?.trim()) return c.title.trim()
  return others(c, me, someone).map((p) => p.name).join(', ') || someone
}

/**
 * Who the person is inside one conversation. Office staff answer a family
 * thread as the school office, which is its member, not them: the office is
 * "me" there, so the family alone names the thread and the office's one shared
 * read position is the one that moves.
 */
export function viewerIn(c: Pick<Conversation, 'members'>, me: string, staff: boolean): string {
  const office = staff ? c.members.find((m) => m.party.kind === 'office') : undefined
  return office ? partyKey(office.party) : me
}

export interface MessageDay {
  day: string
  messages: ConversationMessage[]
}

/** Oldest first, under the school's day. */
export function transcriptDays(messages: readonly ConversationMessage[], timeZone?: string | null): MessageDay[] {
  const days: MessageDay[] = []
  for (const m of [...messages].sort((a, b) => a.seq - b.seq)) {
    const day = schoolDayOf(m.sentAt, timeZone) ?? m.sentAt.slice(0, 10)
    const last = days[days.length - 1]
    if (last?.day === day) last.messages.push(m)
    else days.push({ day, messages: [m] })
  }
  return days
}

/** Pages overlap when a new message arrives between two reads; keep one of each `seq`. */
export function mergeMessages(pages: readonly (readonly ConversationMessage[])[]): ConversationMessage[] {
  const bySeq = new Map<number, ConversationMessage>()
  for (const page of pages) for (const m of page) bySeq.set(m.seq, m)
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq)
}

export interface ReadMarks {
  /** Members whose newest read is this message, so their face sits under it. */
  at: Map<number, Person[]>
  /** The newest message everyone else has read: "Read by" instead of "Read up to here". */
  allRead: number | null
}

export function readMarks(reads: ConversationTranscript['reads'], people: readonly Person[], me: string): ReadMarks {
  const name = new Map(people.map((p) => [partyKey(p.party), p]))
  const at = new Map<number, Person[]>()
  let allRead: number | null = null
  const theirs = reads.filter((r) => partyKey(r.party) !== me && name.has(partyKey(r.party)))
  for (const r of theirs) {
    const list = at.get(r.lastReadSeq) ?? []
    list.push(name.get(partyKey(r.party))!)
    at.set(r.lastReadSeq, list)
  }
  if (people.length > 0 && theirs.length === people.length) allRead = Math.min(...theirs.map((r) => r.lastReadSeq))
  return { at, allRead }
}

export const myReadSeq = (reads: ConversationTranscript['reads'], me: string): number => reads.find((r) => partyKey(r.party) === me)?.lastReadSeq ?? 0

/** The text a reply quote shows: one line, cut. */
export function quoteOf(text: string, max = 80): string {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}
