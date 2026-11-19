import { describe, expect, it } from 'vitest'
import { sortGradeCodes } from '../../schemas/course.form'
import { groupTiles, isSchoolDay, ratesByGrade, schoolWeek, stepSchoolDay, watchList } from './attendance-day'
import type { ClassroomRow } from './classrooms'

const saturdayOff = [6]

describe('stepSchoolDay', () => {
  const calendar = new Map([['2026-11-13', false]])
  it('steps whole days, skipping the weekend and closed days', () => {
    expect(stepSchoolDay('2026-11-16', -1, '2026-11-18', calendar, saturdayOff)).toBe('2026-11-15')
    expect(stepSchoolDay('2026-11-15', -1, '2026-11-18', calendar, saturdayOff)).toBe('2026-11-12')
    expect(stepSchoolDay('2026-11-12', 1, '2026-11-18', calendar, saturdayOff)).toBe('2026-11-15')
  })
  it('never steps past today', () => {
    expect(stepSchoolDay('2026-11-18', 1, '2026-11-18', calendar, saturdayOff)).toBeNull()
  })
  it('the calendar decides when it knows the day', () => {
    expect(isSchoolDay('2026-11-14', new Map([['2026-11-14', true]]), saturdayOff)).toBe(true)
  })
})

describe('schoolWeek', () => {
  it('follows the school week and weekend', () => {
    expect(schoolWeek([6])).toEqual(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
    expect(schoolWeek([0, 6], 'monday')).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
  })
})

describe('watchList', () => {
  const students = [
    { studentId: 'a', name: 'Asha', classroom: 'G5', grade: '5' },
    { studentId: 'b', name: 'Bina', classroom: 'G5', grade: '5' },
    { studentId: 'c', name: 'Chet', classroom: 'G4', grade: '4' },
    { studentId: 'a', name: 'Asha', classroom: 'Math', grade: '5' },
  ]
  const trends = new Map([
    ['a', { rate: 80, totalDays: 60, absentDays: 12 }],
    ['b', { rate: 95, totalDays: 60, absentDays: 3 }],
    ['c', { rate: 50, totalDays: 4, absentDays: 2 }],
  ])
  it('lists students missing 10% or more once, worst first, and leaves the too-new out', () => {
    const w = watchList(students, trends)
    expect(w.chronic.map((s) => [s.studentId, s.rate, s.missed])).toEqual([['a', 80, 12]])
    expect(w.tooNew).toBe(1)
    expect(w.judged).toBe(2)
  })
  it('uses the policy threshold', () => {
    expect(watchList(students, trends, { chronicThresholdPct: 25 }).chronic).toEqual([])
  })
})

describe('ratesByGrade', () => {
  it('averages each student once by their own grade', () => {
    const trends = new Map([['a', { rate: 90, totalDays: 10, absentDays: 1 }], ['b', { rate: 100, totalDays: 10, absentDays: 0 }]])
    expect(ratesByGrade([{ studentId: 'a', grade: '5' }, { studentId: 'b', grade: '5' }, { studentId: 'a', grade: '5' }], trends, sortGradeCodes)).toEqual([{ grade: '5', rate: 95, count: 2 }])
  })
})

describe('groupTiles', () => {
  const r = (id: string, state: 'taken' | 'not_taken' | 'in_progress', grades: string[], teacherName: string) => ({ id, isActive: true, grades, teacherName, today: { state, recorded: 0, total: 1 } }) as unknown as ClassroomRow
  const rows = [r('a', 'taken', ['5'], 'Sunita'), r('b', 'not_taken', ['4'], 'Kishor'), r('c', 'in_progress', ['9', '10'], 'Ramesh')]
  it('puts not taken first by status', () => {
    expect(groupTiles(rows, 'status', sortGradeCodes).map((g) => g.key)).toEqual(['not_taken', 'in_progress', 'taken'])
  })
  it('groups by grade with a two-grade classroom in both', () => {
    expect(groupTiles(rows, 'grade', sortGradeCodes).map((g) => [g.key, g.rows.length])).toEqual([['4', 1], ['5', 1], ['9', 1], ['10', 1]])
  })
})
