import { describe, expect, it } from 'vitest'
import { dayName, groupByDay, linkOf, noteKey, opens, studentOf } from '../inbox-model'

const KID = '6f1c2a40-8d1e-4b7a-9c3e-1a2b3c4d5e01'
const CONV = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'
const note = (deliveredAt: string, link?: string) => ({ sendId: 'a'.repeat(32), category: 'transport' as const, title: 'On the bus', body: '', deliveredAt, ...(link ? { link } : {}) })

describe('inbox model', () => {
  it('groups notes under the school’s day, newest first', () => {
    // 18:30 UTC is already the next day in Kathmandu (UTC+5:45).
    const days = groupByDay([note('2026-12-16T02:00:00.000Z'), note('2026-12-16T18:30:00.000Z'), note('2026-12-15T10:00:00.000Z')], 'Asia/Kathmandu')
    expect(days.map((d) => [d.day, d.notes.length])).toEqual([
      ['2026-12-17', 1],
      ['2026-12-16', 1],
      ['2026-12-15', 1],
    ])
  })

  it('names today and yesterday', () => {
    expect(dayName('2026-12-16', '2026-12-16')).toBe('today')
    expect(dayName('2026-12-15', '2026-12-16')).toBe('yesterday')
    expect(dayName('2026-12-14', '2026-12-16')).toBe('other')
  })

  it('reads the server’s links: a child’s bus, a conversation, nothing else', () => {
    expect(linkOf(note('x', `/transport/students/${KID}/bus`))).toEqual({ kind: 'bus', studentId: KID })
    expect(studentOf(note('x', `/transport/students/${KID}/bus`))).toBe(KID)
    expect(linkOf(note('x', `/messages/${CONV}`))).toEqual({ kind: 'conversation', conversationId: CONV, to: `/messages/conversations/${CONV}` })
    expect(linkOf(note('x', '/notices/4c1d'))).toEqual({ kind: 'none' })
    expect(linkOf(note('x', 'https://elsewhere.example/x'))).toEqual({ kind: 'none' })
    expect(opens(note('x'))).toBe(false)
  })

  it('keys a delivery by send and time', () => {
    expect(noteKey({ sendId: 's', deliveredAt: 't' })).toBe('s:t')
  })
})
