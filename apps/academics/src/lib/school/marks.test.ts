import { describe, expect, it } from 'vitest'
import { classroomMarks, finalizeWindowOpen, hasMarks, summaryMarks } from './marks'
import type { ProgressGrade } from '../progress'

const roster = [
  { studentId: 's1', studentName: 'Asha' },
  { studentId: 's2', studentName: 'Bikash' },
  { studentId: 's3', studentName: 'Chandan' },
]

function grade(studentId: string, numericGrade: number, marks: Array<[string, string, number | undefined, number?]>, isFinal = false): ProgressGrade {
  return {
    studentId,
    numericGrade,
    letterGrade: '',
    isFinal,
    updatedAt: '2026-11-01T00:00:00Z',
    assignments: marks.map(([id, categoryId, earned, possible = 20]) => ({
      assignmentId: id,
      assignmentName: id,
      categoryId,
      possiblePoints: possible,
      earnedPoints: earned,
      dueDate: '2026-11-01',
    })),
  }
}

const base = { roster, passMark: 35, prePrimary: false, weightedCategoryIds: ['tests', 'quizzes'], windowOpen: true }

describe('classroomMarks', () => {
  it('is not started with no assessments', () => {
    expect(classroomMarks({ ...base, grades: [] }).status).toBe('not_started')
  })

  it('counts blanks and leaves them out of the average', () => {
    const grades = [grade('s1', 90, [['q1', 'quizzes', 18], ['t1', 'tests', 18]]), grade('s2', 50, [['q1', 'quizzes', 10], ['t1', 'tests', undefined]])]
    const m = classroomMarks({ ...base, grades })
    expect(m.assessments).toBe(2)
    expect(m.cells).toBe(6)
    expect(m.blanks).toBe(3)
    expect(m.status).toBe('marking')
    expect(m.classAverage).toBe(70)
  })

  it('is ready only with every category used, no blanks and the window open', () => {
    const full = [
      grade('s1', 90, [['q1', 'quizzes', 18], ['t1', 'tests', 18]]),
      grade('s2', 50, [['q1', 'quizzes', 10], ['t1', 'tests', 10]]),
      grade('s3', 30, [['q1', 'quizzes', 6], ['t1', 'tests', 6]]),
    ]
    expect(classroomMarks({ ...base, grades: full }).status).toBe('ready')
    expect(classroomMarks({ ...base, grades: full, windowOpen: false }).status).toBe('marking')
    expect(classroomMarks({ ...base, grades: full, weightedCategoryIds: ['tests', 'quizzes', 'projects'] })).toMatchObject({ status: 'marking', missingCategories: ['projects'] })
  })

  it('reports finalized when every graded student is final', () => {
    const grades = [grade('s1', 90, [['q1', 'quizzes', 18]], true)]
    expect(classroomMarks({ ...base, grades, roster: [roster[0]] }).status).toBe('finalized')
  })

  it('flags zero on every one of two or more assessments', () => {
    const grades = [grade('s1', 0, [['q1', 'quizzes', 0], ['t1', 'tests', 0]]), grade('s2', 0, [['q1', 'quizzes', 0]])]
    expect(classroomMarks({ ...base, grades }).zeroOnEverything).toEqual(['s1'])
  })

  it('does not judge a pre-primary classroom', () => {
    const grades = [grade('s1', 10, [['q1', 'quizzes', 2]])]
    expect(classroomMarks({ ...base, grades, prePrimary: true }).belowPass).toBeNull()
    expect(classroomMarks({ ...base, grades }).belowPass).toBe(1)
  })
})

describe('finalizeWindowOpen', () => {
  it('opens three weeks before grades are due', () => {
    const term = { gradesDueDate: '2027-01-14' }
    expect(finalizeWindowOpen(term, '2026-11-18')).toBe(false)
    expect(finalizeWindowOpen(term, '2026-12-24')).toBe(true)
  })

  it('falls back to two weeks before the term ends, else open', () => {
    expect(finalizeWindowOpen({ endDate: '2026-12-15' }, '2026-12-01')).toBe(true)
    expect(finalizeWindowOpen({ endDate: '2026-12-15' }, '2026-11-30')).toBe(false)
    expect(finalizeWindowOpen(null, '2026-11-18')).toBe(true)
  })
})

describe('summaryMarks (NET-1)', () => {
  const g = { gradedStudentCount: 4, finalizedCount: 0, passingCount: 3, averagePercentage: 61.26 }

  it('keeps the average, graded and below-pass counts the classroom grades give', () => {
    const m = summaryMarks(g, { studentCount: 5, prePrimary: false })
    expect(m).toMatchObject({ graded: 4, classAverage: 61.3, belowPass: 1, unmarked: 1, status: 'marking', fromSummary: true })
    expect(hasMarks(m)).toBe(true)
  })

  it('never judges a pre-primary classroom', () => {
    expect(summaryMarks(g, { studentCount: 4, prePrimary: true }).belowPass).toBeNull()
  })

  it('reads no marks and all-final terms', () => {
    const none = summaryMarks({ gradedStudentCount: 0, finalizedCount: 0, passingCount: 0, averagePercentage: null }, { studentCount: 3, prePrimary: false })
    expect(hasMarks(none)).toBe(false)
    expect(none.status).toBe('not_started')
    expect(summaryMarks({ ...g, finalizedCount: 4 }, { studentCount: 4, prePrimary: false }).status).toBe('finalized')
  })
})
