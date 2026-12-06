import { describe, expect, it } from 'vitest'
import { sortGradeCodes } from '../../schemas/course.form'
import { gradeRates, groupTiles, isSchoolDay, schoolWeek, stepSchoolDay } from './attendance-day'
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

describe('gradeRates (by grade from the overview, S4-03)', () => {
  it('takes each grade from the breakdowns in grade order, to one decimal', () => {
    const byGrade = [
      { gradeLevel: '10', students: 25, rate: 91.26 },
      { gradeLevel: '2', students: 29, rate: 97 },
      { gradeLevel: 'LKG', students: 18, rate: 88.04 },
    ]
    expect(gradeRates(byGrade, sortGradeCodes)).toEqual([
      { grade: 'LKG', rate: 88, count: 18 },
      { grade: '2', rate: 97, count: 29 },
      { grade: '10', rate: 91.3, count: 25 },
    ])
  })

  it('leaves out a grade with nothing recorded, and has nothing without breakdowns', () => {
    expect(gradeRates([{ gradeLevel: '5', students: 27, rate: null }], sortGradeCodes)).toEqual([])
    expect(gradeRates(undefined, sortGradeCodes)).toEqual([])
  })
})

describe('groupTiles', () => {
  const r = (id: string, state: 'taken' | 'not_taken' | 'in_progress', grades: string[], teacherName: string) => ({ id, isActive: true, grades, teacherName, today: { state, recorded: 0, total: 1 } }) as unknown as ClassroomRow
  const rows = [r('a', 'taken', ['5'], 'Sunita'), r('b', 'not_taken', ['4'], 'Kishor'), r('c', 'in_progress', ['9', '10'], 'Ramesh')]
  it('puts not marked first by status', () => {
    expect(groupTiles(rows, 'status', sortGradeCodes).map((g) => g.key)).toEqual(['not_taken', 'in_progress', 'taken'])
  })
  it('groups by grade with a two-grade classroom in both', () => {
    expect(groupTiles(rows, 'grade', sortGradeCodes).map((g) => [g.key, g.rows.length])).toEqual([['4', 1], ['5', 1], ['9', 1], ['10', 1]])
  })
})
