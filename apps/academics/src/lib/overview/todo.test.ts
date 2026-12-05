import { describe, expect, it } from 'vitest'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { buildTodoFeed, partOfDay, weekOfTerm } from './todo'

const today = '2026-11-28'
const ex = (o: Partial<ExamResponseDto>) => ({ examId: 'x', examName: 'X', status: 'draft', startDate: today, endDate: today, updatedAt: `${today}T00:00:00Z`, ...o }) as ExamResponseDto

describe('buildTodoFeed', () => {
  it('orders by urgency and caps at six', () => {
    const feed = buildTodoFeed({
      today,
      attendance: { recorded: 10, total: 30 },
      exams: [ex({ examId: 'p', status: 'closed', resultGenerationStatus: 'generated' }), ex({ examId: 'f', status: 'closed', resultGenerationStatus: 'failed' }), ex({ examId: 'l', status: 'in_progress' })],
      draftCards: new Map([['p', { drafts: 32, capped: false }]]),
      atRisk: [{ studentName: 'A' }, { studentName: 'B' }, { studentName: 'C' }],
    })
    expect(feed.map((f) => f.kind)).toEqual(['examEndsToday', 'resultsFailed', 'attendance', 'publish', 'atRisk'])
    expect(feed.find((f) => f.kind === 'atRisk')?.values).toEqual({ names: 'A, B', more: 1, count: 3 })
    expect(feed.find((f) => f.kind === 'publish')?.values.count).toBe(32)
    const many = buildTodoFeed({ today, attendance: null, exams: Array.from({ length: 9 }, (_, i) => ex({ examId: `e${i}`, status: 'in_progress' })), draftCards: new Map(), atRisk: null })
    expect(many).toHaveLength(6)
  })

  it('leaves out what is done or not visible', () => {
    expect(buildTodoFeed({ today, attendance: { recorded: 30, total: 30 }, exams: null, draftCards: new Map(), atRisk: [] })).toEqual([])
    expect(buildTodoFeed({ today, attendance: null, exams: [ex({ status: 'closed', resultGenerationStatus: 'generated' })], draftCards: new Map([['x', { drafts: 0, capped: false }]]), atRisk: null })).toEqual([])
  })

  it('counts weeks of the term and the part of day', () => {
    expect(weekOfTerm({ startDate: '2026-11-01' }, '2026-11-01')).toBe(1)
    expect(weekOfTerm({ startDate: '2026-11-01' }, '2026-11-15')).toBe(3)
    expect(partOfDay('UTC', new Date('2026-11-28T08:00:00Z'))).toBe('morning')
    expect(partOfDay('UTC', new Date('2026-11-28T19:00:00Z'))).toBe('evening')
    // 02:00 is still "evening", as on Home — not "morning" (#752 CAL-3).
    expect(partOfDay('UTC', new Date('2026-11-28T02:00:00Z'))).toBe('evening')
  })
})
