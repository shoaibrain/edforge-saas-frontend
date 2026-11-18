import { describe, expect, it } from 'vitest'
import { absenceStanding, atSchool, classroomToday } from './attendance'

describe('classroomToday', () => {
  it('reads taken, in progress and not taken from the counts', () => {
    expect(classroomToday({ studentCount: 17, recordedCount: 17 }).state).toBe('taken')
    expect(classroomToday({ studentCount: 30, recordedCount: 12 })).toEqual({ state: 'in_progress', recorded: 12, total: 30 })
    expect(classroomToday({ studentCount: 15, recordedCount: 0 }).state).toBe('not_taken')
    expect(classroomToday({ studentCount: 15, recordedCount: 3, isComplete: true }).state).toBe('taken')
    expect(classroomToday(undefined).state).toBe('not_taken')
  })

  it('is off when the classroom does not meet today', () => {
    expect(classroomToday({ studentCount: 2, recordedCount: 0 }, false).state).toBe('off')
  })
})

describe('atSchool', () => {
  it('counts tardy and remote as present and never passes 100%', () => {
    const r = atSchool([
      { studentId: 'a', status: 'present' },
      { studentId: 'b', status: 'late' },
      { studentId: 'c', status: 'remote' },
      { studentId: 'd', status: 'absent' },
    ])
    expect(r).toEqual({ marked: 4, present: 3, absent: 1, tardy: 1, rate: 75 })
  })

  it('counts a student once, at their best status across classrooms', () => {
    const r = atSchool([
      { studentId: 'a', status: 'absent' },
      { studentId: 'a', status: 'present' },
      { studentId: 'b', status: 'absent' },
    ])
    expect(r).toMatchObject({ marked: 2, present: 1, absent: 1, rate: 50 })
  })

  it('weighs a half day as half and follows the excused treatment', () => {
    expect(atSchool([{ studentId: 'a', status: 'half_day' }, { studentId: 'b', status: 'present' }]).rate).toBe(75)
    expect(atSchool([{ studentId: 'a', status: 'excused' }]).rate).toBe(0)
    expect(atSchool([{ studentId: 'a', status: 'excused' }], { excusedTreatment: 'present_for_rate' }).rate).toBe(100)
  })

  it('uses the policy categories when given', () => {
    expect(atSchool([{ studentId: 'a', status: 'late' }], { attendingCategories: ['present'] }).rate).toBe(0)
  })

  it('has no rate when nobody is marked', () => {
    expect(atSchool([]).rate).toBeNull()
  })
})

describe('absenceStanding', () => {
  it('flags missing 10% or more after enough school days', () => {
    expect(absenceStanding(90, 40)).toBe('chronic')
    expect(absenceStanding(90.5, 40)).toBe('ok')
    expect(absenceStanding(50, 4)).toBe('too_new')
    expect(absenceStanding(85, 40, { chronicThresholdPct: 20 })).toBe('ok')
  })
})
