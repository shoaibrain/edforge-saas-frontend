import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { examRow, type ExamDates } from '../exams/exams-list'
import { buildColumns, type ProgressGrade } from '../progress'

// 00:01 on 1 December in Kathmandu, still 30 November in UTC.
const AFTER_MIDNIGHT = '2026-11-30T18:16:00.000Z'

beforeEach(() => broadcastSchoolChange('school-1', 'active', { timezone: 'Asia/Kathmandu' } as never))
afterEach(() => resetSchoolContext())

describe('a stored moment is the day it was at the school', () => {
  it('for the day an exam was published', () => {
    const seen: string[] = []
    const dates: ExamDates = { day: (d) => d, monthLong: (d) => d, monthDay: (d) => (seen.push(d), d), sameMonth: () => true }
    examRow({ examId: 'e', examName: 'Exam', status: 'published', startDate: '2026-11-16', publishedAt: AFTER_MIDNIGHT } as never, (k) => k, dates, '2027-02-10')
    expect(seen).toContain('2026-12-01')
    expect(seen).not.toContain('2026-11-30')
  })

  it('for a marked assessment with no due date, while a due date stays as written', () => {
    const grade = (assignmentId: string, over: object) => ({ assignmentId, assignmentName: assignmentId, possiblePoints: 10, ...over })
    const columns = buildColumns(
      [{ studentId: 's', assignments: [grade('marked', { gradedAt: AFTER_MIDNIGHT }), grade('due', { dueDate: '2026-11-30' })] } as unknown as ProgressGrade],
      new Set(),
    )
    expect(columns.map((c) => [c.id, c.date])).toEqual([['due', '2026-11-30'], ['marked', '2026-12-01']])
  })
})
