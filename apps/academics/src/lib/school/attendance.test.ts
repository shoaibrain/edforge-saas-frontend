import { describe, expect, it } from 'vitest'
import { atSchool, classroomToday, classroomsToday, isTaken, schoolMarked, summaryDay, summarySchoolDay } from './attendance'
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
  // The parity school's morning, as `/sections/summary` gives it.
  const items = PARITY_CLASSROOMS.map(([name, students, present]) => ({
    sectionId: name,
    studentCount: students,
    attendance:
      present === null
        ? { recordedCount: 0, byStatus: {} as Record<string, number>, state: 'not_started' }
        : { recordedCount: students, byStatus: { present, absent: students - present }, state: 'complete' },
  }))

  it('reads the parity fixture: 113 of 272 marked, 4 of 10 classrooms taken, no share yet', () => {
    expect(classroomsToday(items.map((i) => summaryDay(i)))).toEqual({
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

  it('counts present by the school policy: late and remote attend, half a day is half, excused only when the policy says', () => {
    const item = { studentCount: 6, attendance: { recordedCount: 6, byStatus: { present: 2, late: 1, half_day: 2, excused: 1 }, state: 'complete' } }
    expect(summaryDay(item)).toEqual({ studentCount: 6, recordedCount: 6, presentCount: 4, isComplete: true })
    expect(summaryDay(item, { excusedTreatment: 'present_for_rate' }).presentCount).toBe(5)
  })
})

describe('summarySchoolDay — the Attendance tab from one sections summary (S4-03)', () => {
  type Item = { studentCount: number; attendance: { recordedCount: number; byStatus: Record<string, number>; state: string } }
  const item = (studentCount: number, present: number | null): Item => ({
    studentCount,
    attendance: present === null
      ? { recordedCount: 0, byStatus: {}, state: 'not_started' }
      : { recordedCount: studentCount, byStatus: { present: present - 1, late: 1, absent: studentCount - present }, state: 'complete' },
  })

  it('gives the parity school its one sentence: 113 of 272 marked, 4 of 10 classrooms taken', () => {
    const day = summarySchoolDay(PARITY_CLASSROOMS.map(([, n, p]) => item(n, p)))
    expect([day.marked, day.enrolled, day.classroomsTaken, day.classrooms]).toEqual([PARITY.marked, PARITY.enrolled, PARITY.classroomsTaken, PARITY.classrooms])
    // Present so far: 29 + 27 + 27 + 25 of 113 marked; tardy counts present by default.
    expect(day.rateSoFar).toBe(95.6)
    expect(day.absent).toBe(113 - 108)
    expect(day.tardy).toBe(4)
  })

  it('has no share before anyone is marked, and skips a classroom with nobody on its roster', () => {
    const day = summarySchoolDay([item(0, null), item(30, null)])
    expect(day.rateSoFar).toBeNull()
    expect(day.classrooms).toBe(1)
  })

  it('follows the counting policy: excused counts present only when the school says so', () => {
    const excused = [{ studentCount: 2, attendance: { recordedCount: 2, byStatus: { present: 1, excused: 1 }, state: 'complete' } }]
    expect(summarySchoolDay(excused).rateSoFar).toBe(50)
    expect(summarySchoolDay(excused, { excusedTreatment: 'present_for_rate' }).rateSoFar).toBe(100)
  })
})

describe('schoolMarked (#976 QA P0-2)', () => {
  it('counts students marked of the school enrolled, not of the classroom rosters', () => {
    // 269 enrolled at the school; the classrooms roster 139 of them. The headline is 20 of 269.
    expect(schoolMarked({ totalStudents: 269, totalRecorded: 20, present: 18, absent: 2, excused: 0 })).toEqual({ marked: 20, enrolled: 269 })
  })

  it('falls back to present + absent + excused when the summary has no recorded count', () => {
    expect(schoolMarked({ totalStudents: 50, present: 30, absent: 4, excused: 1 })).toEqual({ marked: 35, enrolled: 50 })
  })

  it('is null without a summary: no figure is guessed', () => {
    expect(schoolMarked(undefined)).toBeNull()
    expect(schoolMarked(null)).toBeNull()
  })
})
