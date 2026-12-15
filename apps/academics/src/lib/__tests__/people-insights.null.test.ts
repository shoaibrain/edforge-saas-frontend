import { describe, expect, it } from 'vitest'
import { buildPeopleRows, DEFAULT_THRESHOLDS } from '../people-insights'

describe('people-insights null grades (#1116)', () => {
  it('treats numericGrade: null and isPassing: null as ungraded (null mark, not 0% or fail)', () => {
    const rows = buildPeopleRows({
      roster: [
        { studentId: 's1', studentName: 'Asha Rai', currentGradeLevel: '5', enrolledAt: '2026-04-15' },
      ],
      trends: {},
      today: [],
      grades: [
        { studentId: 's1', numericGrade: null, letterGrade: null, isPassing: null, updatedAt: '2026-12-14T10:00:00Z' },
      ],
      courseGrades: ['5'],
      thresholds: { ...DEFAULT_THRESHOLDS, passMark: 35 },
    })

    expect(rows).toHaveLength(1)
    expect(rows[0].mark).toBeNull()
    expect(rows[0].belowPass).toBe(false)
  })

  it('treats totalDays: 0 as null attendance, never 100% or 0% (#1139)', () => {
    const rows = buildPeopleRows({
      roster: [{ studentId: 's1', studentName: 'Asha Rai', currentGradeLevel: '5', enrolledAt: '2026-04-15' }],
      trends: { s1: { rate: 100, series: [], trend: 'stable', totalDays: 0, absentDays: 0 } },
      today: [],
      grades: [],
      courseGrades: ['5'],
      thresholds: DEFAULT_THRESHOLDS,
    })

    expect(rows[0].attendance).toBeNull()
  })
})
