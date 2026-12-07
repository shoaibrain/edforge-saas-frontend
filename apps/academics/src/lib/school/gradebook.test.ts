import { describe, expect, it } from 'vitest'
import { classroomDetail, statusCounts, termExamFor, termExamsState, toCheck } from './gradebook'
import type { ClassroomRow } from './classrooms'
import type { ClassroomMarks } from './marks'

const policy = {
  minimumPassingGrade: 35,
  roundingRule: 'nearest' as const,
  letterGrades: [
    { letter: 'A+', minPercentage: 90, maxPercentage: 100, gpaPoints: 4 },
    { letter: 'B', minPercentage: 60, maxPercentage: 89.99, gpaPoints: 3 },
    { letter: 'D', minPercentage: 35, maxPercentage: 59.99, gpaPoints: 1.6 },
    { letter: 'E', minPercentage: 0, maxPercentage: 34.99, gpaPoints: 0 },
    { letter: 'NG', minPercentage: 0, maxPercentage: 0, gpaPoints: 0, isTerminalFail: true },
  ],
  categoryWeights: [
    { categoryId: 'hw', categoryName: 'Homework', weight: 30 },
    { categoryId: 'pj', categoryName: 'Projects', weight: 20 },
  ],
}

describe('termExamFor', () => {
  const exams = [
    { examId: 'e1', status: 'published', gradeLevels: ['9', '10'] },
    { examId: 'e2', status: 'scheduled', startDate: '2027-01-10', gradeLevels: ['5'] },
    { examId: 'e3', status: 'draft' },
  ]
  it('matches by grade, and an exam without grades covers every grade', () => {
    expect(termExamFor(['9'], exams.slice(0, 2)).state).toBe('published')
    expect(termExamFor(['5'], exams.slice(0, 2)).exam?.examId).toBe('e2')
    expect(termExamFor(['4'], exams.slice(0, 2)).state).toBe('none')
    expect(termExamFor(['4'], exams).state).toBe('draft')
  })
  it('the school state is the exam furthest behind', () => {
    expect(termExamsState(exams.slice(0, 2))).toBe('scheduled')
    expect(termExamsState([])).toBe('none')
  })
})

describe('classroomDetail', () => {
  const roster = [{ studentId: 'a', studentName: 'Asha' }, { studentId: 'b', studentName: 'Bikash' }, { studentId: 'c', studentName: 'Chandra' }]
  const g = (studentId: string, numericGrade: number, marks: Record<string, number | undefined>) => ({
    studentId,
    numericGrade,
    letterGrade: '',
    isFinal: false,
    updatedAt: '2026-11-01',
    assignments: Object.entries(marks).map(([id, earned]) => ({ assignmentId: id, assignmentName: id === 'q1' ? 'Quiz 1' : 'Reading', categoryId: 'hw', possiblePoints: 10, earnedPoints: earned })),
  })
  const grades = [g('a', 89.995, { q1: 9, r1: 10 }), g('b', 40, { q1: 4 }), g('c', 0, { q1: 0, r1: 0 })]

  it('counts letters with the policy rounding, leaving NG out', () => {
    const d = classroomDetail({ roster, grades, policy, zeroOnEverything: ['c'], missingCategoryIds: ['pj'] })
    expect(d.letters).toEqual([
      { letter: 'A+', count: 1, passing: true },
      { letter: 'D', count: 1, passing: true },
      { letter: 'E', count: 1, passing: false },
    ])
  })

  it('lists assessments with blanks, zero names and missing categories by name', () => {
    const d = classroomDetail({ roster, grades, policy, zeroOnEverything: ['c'], missingCategoryIds: ['pj'] })
    expect(d.assessments.map((a) => [a.name, a.categoryName, a.entered, a.blanks])).toEqual([
      ['Quiz 1', 'Homework', 3, 0],
      ['Reading', 'Homework', 2, 1],
    ])
    expect(d.zeroNames).toEqual(['Chandra'])
    expect(d.missingCategories).toEqual(['Projects'])
  })
})

function marks(p: Partial<ClassroomMarks>): ClassroomMarks {
  return { assessments: 1, entered: 1, cells: 1, blanks: 0, classAverage: 80, graded: 1, belowPass: 0, zeroOnEverything: [], zeroCount: 0, missingCategories: [], status: 'marking', ...p }
}
const row = (id: string, m: ClassroomMarks | null, isActive = true) => ({ id, isActive, marks: m }) as unknown as ClassroomRow

describe('totals', () => {
  const rows = [
    row('a', marks({ status: 'not_started', assessments: 0 })),
    row('b', marks({ blanks: 10 })),
    row('c', marks({ blanks: 3, zeroOnEverything: ['x', 'y'], zeroCount: 2 })),
    row('d', marks({ status: 'finalized' })),
    row('e', null),
    row('f', marks({ blanks: 5 }), false),
  ]
  it('counts statuses of open classrooms with marks loaded', () => {
    expect(statusCounts(rows)).toEqual({ all: 4, not_started: 1, marking: 2, ready: 0, finalized: 1 })
  })
  it('totals blank marks and zero-on-everything students', () => {
    expect(toCheck(rows)).toEqual({ blanks: 13, blankClassrooms: 2, zero: 2, zeroClassrooms: 1 })
  })
})
