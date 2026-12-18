import { describe, expect, it } from 'vitest'
import type { Conversation, ConversationMessage } from '@edforge/api-client/school-life'
import { mergeMessages, myReadSeq, others, quoteOf, readMarks, titleOf, transcriptDays } from '../conversation-model'

const staff = (id: string, label?: string) => ({ party: { kind: 'staff' as const, id }, label })
const convo = (over: Partial<Conversation> = {}): Conversation => ({
  conversationId: 'c1',
  schoolId: 's1',
  kind: 'group',
  title: 'Grade 10 teachers',
  members: [staff('me', 'Sita Adhikari'), staff('k', 'Kamala Shrestha'), staff('r', 'Ramesh KC')],
  lastSeq: 3,
  lastMessageAt: '2026-12-16T04:30:00.000Z',
  lastMessagePreview: 'x',
  unread: 0,
  createdAt: '2026-12-10T04:30:00.000Z',
  ...over,
})
const msg = (seq: number, sentAt: string): ConversationMessage => ({ seq, sender: { kind: 'staff', id: 'k' }, text: `m${seq}`, sentAt })

describe('titles and people', () => {
  it('a group uses its title; a direct thread is the other person; a nameless member reads as Someone', () => {
    expect(titleOf(convo(), 'staff:me', 'Someone')).toBe('Grade 10 teachers')
    expect(titleOf(convo({ kind: 'direct', title: undefined, members: [staff('me'), staff('k', 'Kamala Shrestha')] }), 'staff:me', 'Someone')).toBe('Kamala Shrestha')
    expect(others(convo({ members: [staff('me'), staff('k')] }), 'staff:me', 'Someone')).toEqual([{ party: { kind: 'staff', id: 'k' }, name: 'Someone' }])
  })
})

describe('transcript', () => {
  it('groups by the school day, oldest first (Kathmandu is ahead of UTC)', () => {
    const days = transcriptDays([msg(2, '2026-12-16T19:00:00.000Z'), msg(1, '2026-12-16T05:00:00.000Z')], 'Asia/Kathmandu')
    expect(days.map((d) => [d.day, d.messages.map((m) => m.seq)])).toEqual([
      ['2026-12-16', [1]],
      ['2026-12-17', [2]],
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
