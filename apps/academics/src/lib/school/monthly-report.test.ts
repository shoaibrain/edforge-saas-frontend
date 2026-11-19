import { describe, expect, it } from 'vitest'
import { sortGradeCodes } from '../../schemas/course.form'
import { groupByGrade, monthDays, rowRate, sortRows, type ReportRow } from './monthly-report'

const r = (id: string, grade: string, p: number, a: number, e: number, days: number): ReportRow => ({ studentId: id, studentName: id, gradeLevel: grade, presentDays: p, absentDays: a, excusedDays: e, totalSchoolDays: days })
const rows = [r('Asha', '5', 14, 1, 0, 15), r('Bina', '5', 10, 3, 2, 15), r('Chet', 'UKG', 15, 0, 0, 15), r('Dev', '10', 0, 0, 0, 0)]

describe('groupByGrade', () => {
  it('groups in catalog order with student-day totals', () => {
    const { grades, all } = groupByGrade(rows, sortGradeCodes, 'grade')
    expect(grades.map((g) => [g.grade, g.students, g.days, g.present, g.rate])).toEqual([
      ['UKG', 1, 15, 15, 100],
      ['5', 2, 30, 24, 80],
      ['10', 1, 0, 0, null],
    ])
    expect(all).toEqual({ students: 4, days: 45, present: 39, absent: 4, excused: 2, rate: 86.7 })
  })
})

describe('sortRows', () => {
  it('sorts by lowest present rate or most absences', () => {
    expect(sortRows(rows, 'rate').map((x) => x.studentId)).toEqual(['Bina', 'Asha', 'Chet', 'Dev'])
    expect(sortRows(rows, 'absences')[0].studentId).toBe('Bina')
    expect(rowRate(rows[3])).toBeNull()
  })
})

describe('monthDays', () => {
  it('marks weekends and closed days as not school days', () => {
    const days = monthDays('2026-11-13', '2026-11-16', new Map([['2026-11-16', false]]), [6])
    expect(days.map((d) => [d.day, d.school])).toEqual([
      ['2026-11-13', true],
      ['2026-11-14', false],
      ['2026-11-15', true],
      ['2026-11-16', false],
    ])
  })
})
