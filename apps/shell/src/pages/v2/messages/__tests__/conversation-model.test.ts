import { describe, expect, it } from 'vitest'
import type { Conversation, ConversationPage } from '@edforge/api-client/hooks'
type ConversationMessage = ConversationPage['items'][number]
import { mergeMessages, myReadSeq, others, quoteOf, readMarks, titleOf, transcriptDays } from '../conversation-model'

const staff = (id: string, label?: string) => ({ party: { kind: 'staff' as const, id }, label })
const convo = (over: Partial<Conversation> = {}): Conversation => ({
  conversationId: 'c1',
  schoolId: 's1',
  kind: 'group',
  title: 'Grade 11 teachers',
  members: [staff('me', 'Claire Greene'), staff('k', 'Paul Rivera'), staff('r', 'Angela Thomas')],
  lastSeq: 3,
  lastMessageAt: '2027-02-10T16:30:00.000Z',
  lastMessagePreview: 'x',
  unread: 0,
  createdAt: '2027-02-01T16:30:00.000Z',
  ...over,
})
const msg = (seq: number, sentAt: string): ConversationMessage => ({ seq, sender: { kind: 'staff', id: 'k' }, text: `m${seq}`, sentAt })

describe('titles and people', () => {
  it('a group uses its title; a direct thread is the other person; a nameless member reads as Someone', () => {
    expect(titleOf(convo(), 'staff:me', 'Someone')).toBe('Grade 11 teachers')
    expect(titleOf(convo({ kind: 'direct', title: undefined, members: [staff('me'), staff('k', 'Paul Rivera')] }), 'staff:me', 'Someone')).toBe('Paul Rivera')
    expect(others(convo({ members: [staff('me'), staff('k')] }), 'staff:me', 'Someone')).toEqual([{ party: { kind: 'staff', id: 'k' }, name: 'Someone' }])
  })
})

describe('transcript', () => {
  it('groups by the school day, oldest first (Denver is behind UTC)', () => {
    const days = transcriptDays([msg(2, '2027-02-10T17:00:00.000Z'), msg(1, '2027-02-10T03:00:00.000Z')], 'America/Denver')
    expect(days.map((d) => [d.day, d.messages.map((m) => m.seq)])).toEqual([
      ['2027-02-09', [1]],
      ['2027-02-10', [2]],
    ])
  })
  it('keeps one message per seq when pages overlap', () => {
    expect(mergeMessages([[msg(3, 'a'), msg(2, 'a')], [msg(2, 'a'), msg(1, 'a')]]).map((m) => m.seq)).toEqual([1, 2, 3])
  })
  it('quotes one cut line', () => {
    expect(quoteOf('a\n  b')).toBe('a b')
    expect(quoteOf('x'.repeat(100), 10)).toBe(`${'x'.repeat(9)}…`)
  })
})

describe('read marks', () => {
  const people = others(convo(), 'staff:me', 'Someone')
  const reads = [
    { party: { kind: 'staff' as const, id: 'me' }, lastReadSeq: 1 },
    { party: { kind: 'staff' as const, id: 'k' }, lastReadSeq: 2 },
    { party: { kind: 'staff' as const, id: 'r' }, lastReadSeq: 3 },
  ]
  it('puts each other member under the newest message they read, never the caller', () => {
    const marks = readMarks(reads, people, 'staff:me')
    expect([...marks.at.keys()].sort()).toEqual([2, 3])
    expect(marks.allRead).toBe(2)
  })
  it('allRead stays null until everyone else has a mark', () => {
    expect(readMarks(reads.slice(0, 2), people, 'staff:me').allRead).toBeNull()
  })
  it('reads the caller\'s own mark', () => {
    expect(myReadSeq(reads, 'staff:me')).toBe(1)
    expect(myReadSeq([], 'staff:me')).toBe(0)
  })
})
