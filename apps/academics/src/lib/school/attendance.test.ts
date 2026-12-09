import { describe, expect, it } from 'vitest'
import { atSchool, classroomToday, classroomsToday, isTaken, schoolMarked } from './attendance'
import { PARITY, PARITY_CLASSROOMS } from '../../../../../test-utils/fixtures/parity-school'

describe('classroomToday', () => {
  it('reads taken, in progress and not marked from the counts', () => {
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

describe('classroomsToday — one rule for every surface (S3-02)', () => {
  // The parity school's morning, one classroom each.
  const items = PARITY_CLASSROOMS.map(([, students, present]) =>
    present === null ? { studentCount: students, recordedCount: 0 } : { studentCount: students, recordedCount: students, presentCount: present, isComplete: true },
  )

  it('reads the parity fixture: 113 of 272 marked, 4 of 10 classrooms taken, no share yet', () => {
    expect(classroomsToday(items)).toEqual({
      marked: PARITY.marked,
      enrolled: PARITY.enrolled,
      classroomsTaken: PARITY.classroomsTaken,
      classrooms: PARITY.classrooms,
      presentPct: null,
    })
  })

  it('gives the share present only once every classroom is taken', () => {
    const done = items.map((i) => ({ studentCount: i.studentCount, recordedCount: i.studentCount, presentCount: i.studentCount - 1 }))
    const day = classroomsToday(done)
    expect(day.classroomsTaken).toBe(10)
    expect(day.marked).toBe(272)
    expect(day.presentPct).toBe(Math.round(((272 - 10) / 272) * 100))
    // One classroom one student short: not marked, so no share.
    done[0] = { ...done[0], recordedCount: done[0].studentCount - 1 }
    expect(classroomsToday(done)).toMatchObject({ classroomsTaken: 9, marked: 271, presentPct: null })
  })

  it('taken means every enrolled student is marked; an empty classroom is not counted', () => {
    expect(isTaken({ studentCount: 30, recordedCount: 30 })).toBe(true)
    expect(isTaken({ studentCount: 30, recordedCount: 29 })).toBe(false)
    expect(isTaken({ studentCount: 0, recordedCount: 0 })).toBe(false)
    expect(classroomsToday([{ studentCount: 0, recordedCount: 0 }, { studentCount: 5, recordedCount: 7 }])).toEqual({ marked: 5, enrolled: 5, classroomsTaken: 1, classrooms: 1, presentPct: null })
  })
})

describe('schoolMarked (#976 QA P0-2)', () => {
  it('counts students marked of the school enrolled, not of the classroom rosters', () => {
    // 269 enrolled at the school; the classrooms roster 139 of them. The headline is 20 of 269.
    expect(schoolMarked({ totalStudents: 269, totalRecorded: 20, present: 18, absent: 2, excused: 0 })).toEqual({ marked: 20, enrolled: 269 })
  })

  it('falls back to present + late + absent + excused when the summary has no recorded count', () => {
    expect(schoolMarked({ totalStudents: 50, present: 30, absent: 4, excused: 1 })).toEqual({ marked: 35, enrolled: 50 })
    // A student marked late was marked.
    expect(schoolMarked({ totalStudents: 50, present: 30, late: 2, absent: 4, excused: 1 })).toEqual({ marked: 37, enrolled: 50 })
  })

  it('is null when the school has no students enrolled: no share of zero is drawn', () => {
    expect(schoolMarked({ totalStudents: 0, totalRecorded: 0 })).toBeNull()
  })

  it('is null without a summary: no figure is guessed', () => {
    expect(schoolMarked(undefined)).toBeNull()
    expect(schoolMarked(null)).toBeNull()
  })
})
