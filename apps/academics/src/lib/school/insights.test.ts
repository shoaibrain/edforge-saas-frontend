import { describe, expect, it } from 'vitest'
import { sortGradeCodes } from '../../schemas/course.form'
import { buildInsights, type InsightsBook } from './insights'
import type { ClassroomRow } from './classrooms'

const policy = {
  minimumPassingGrade: 35,
  letterGrades: [
    { letter: 'A', minPercentage: 80, maxPercentage: 100, gpaPoints: 4 },
    { letter: 'C', minPercentage: 35, maxPercentage: 79.99, gpaPoints: 2 },
    { letter: 'E', minPercentage: 0, maxPercentage: 34.99, gpaPoints: 0 },
  ],
  categoryWeights: [
    { categoryId: 'hw', categoryName: 'Homework', weight: 30 },
    { categoryId: 'pj', categoryName: 'Projects', weight: 20 },
  ],
}

const row = (id: string, p: Partial<ClassroomRow> = {}) =>
  ({ id, title: id, courseId: `c-${id}`, courseName: `Course ${id}`, courseCode: id.toUpperCase(), grades: ['5'], isActive: true, enrolled: 3, prePrimary: false, ...p }) as unknown as ClassroomRow

const grade = (studentId: string, pct: number, marks: Record<string, number | undefined>) => ({
  studentId,
  numericGrade: pct,
  letterGrade: '',
  isFinal: false,
  updatedAt: '2026-11-01',
  assignments: Object.entries(marks).map(([id, earned]) => ({ assignmentId: id, assignmentName: id, categoryId: 'hw', possiblePoints: 10, earnedPoints: earned })),
})

const books = new Map<string, InsightsBook>([
  ['g5', { roster: [{ studentId: 'a', studentName: 'Asha', currentGradeLevel: '5' }, { studentId: 'b', studentName: 'Bina', currentGradeLevel: '5' }, { studentId: 'z', studentName: 'Zara', currentGradeLevel: '5' }], grades: [grade('a', 90, { q: 9, r: 9 }), grade('b', 30, { q: 3 }), grade('z', 0, { q: 0, r: 0 })] }],
  ['ma', { roster: [{ studentId: 'a', studentName: 'Asha', currentGradeLevel: '5' }], grades: [grade('a', 70, { t: 7 })] }],
  ['ukg', { roster: [{ studentId: 'u', studentName: 'Ujjwal', currentGradeLevel: 'UKG' }], grades: [grade('u', 20, { p: 2 })] }],
  ['g4', { roster: [{ studentId: 'k', studentName: 'Kiran', currentGradeLevel: '4' }], grades: [] }],
])
const rows = [row('g5'), row('ma'), row('ukg', { grades: ['UKG'], prePrimary: true, enrolled: 1 }), row('g4', { grades: ['4'], enrolled: 12 }), row('closed', { isActive: false })]

describe('buildInsights', () => {
  const ins = buildInsights({ rows, books, policy, passMark: 35, gradeOrder: sortGradeCodes, prePrimaryUnjudged: true })

  it('counts each student once, averaging their classrooms', () => {
    expect(ins.students.find((s) => s.studentId === 'a')?.average).toBe(80)
    expect(ins.students).toHaveLength(4)
    expect(ins.totalStudents).toBe(5)
    expect(ins.classroomsWithMarks).toBe(3)
    expect(ins.noMarksClassrooms).toBe(1)
    expect(ins.noMarksSeats).toBe(12)
  })

  it('while pre-primary is not judged, judges and letters only Grades 1 and up', () => {
    expect(ins.belowPass.map((s) => s.studentId)).toEqual(['z', 'b'])
    expect(ins.prePrimaryCount).toBe(1)
    expect(ins.letters.map((l) => [l.letter, l.count])).toEqual([
      ['A', 1],
      ['C', 0],
      ['E', 2],
    ])
  })

  it('judges pre-primary like any other grade while the server does', () => {
    const judged = buildInsights({ rows: rows.map((r) => ({ ...r, prePrimary: false })), books, policy, passMark: 35, gradeOrder: sortGradeCodes, prePrimaryUnjudged: false })
    expect(judged.prePrimaryCount).toBe(0)
    expect(judged.belowPass.map((s) => s.studentId)).toEqual(['z', 'u', 'b'])
    expect(judged.letters.map((l) => [l.letter, l.count])).toEqual([
      ['A', 1],
      ['C', 0],
      ['E', 3],
    ])
    expect(judged.byGrade.find((g) => g.grade === 'UKG')?.prePrimary).toBe(false)
    expect(judged.byCourse.find((c) => c.courseId === 'c-ukg')).toMatchObject({ prePrimary: false, belowPass: 1 })
  })

  it('finds zero on everything (two or more assessments) and blank marks', () => {
    expect(ins.zero.map((z) => z.name)).toEqual(['Zara'])
    expect(ins.blanks).toBe(1)
    expect(ins.blankList[0]).toMatchObject({ classroomId: 'g5', total: 1, items: [{ name: 'r', blanks: 1 }] })
  })

  it('groups by each student\'s own grade, by category and by course', () => {
    expect(ins.byGrade.map((g) => [g.grade, g.count, g.prePrimary])).toEqual([
      ['UKG', 1, true],
      ['5', 3, false],
    ])
    expect(ins.gradesWithoutMarks).toEqual(['4'])
    expect(ins.byCategory.map((c) => [c.name, c.assessments, c.average === null])).toEqual([
      ['Homework', 4, false],
      ['Projects', 0, true],
    ])
    expect(ins.byCourse.find((c) => c.courseId === 'c-ukg')).toMatchObject({ prePrimary: true, belowPass: null })
    expect(ins.byCourse.find((c) => c.courseId === 'c-g5')).toMatchObject({ withMarks: 3, belowPass: 2 })
  })

  it('narrows to one course', () => {
    const one = buildInsights({ rows, books, policy, passMark: 35, courseId: 'c-ma', gradeOrder: sortGradeCodes, prePrimaryUnjudged: true })
    expect(one.students.map((s) => [s.studentId, s.average])).toEqual([['a', 70]])
  })
})
