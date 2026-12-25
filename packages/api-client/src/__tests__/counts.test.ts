/**
 * Every count, at the sample school's figures for its one day (438 students,
 * 26 classes, 48 staff, attendance at 10:48 AM).
 */
import { describe, expect, it } from 'vitest'
import {
  approvalsWaiting,
  attendanceToday,
  boarders,
  homeroomClasses,
  known,
  lateBills,
  NOT_TAKEN,
  OFF,
  riders,
  staffAway,
  staffIn,
  staffNotIn,
  staffOnStaff,
  studentsEnrolled,
  UNAVAILABLE,
} from '../hooks'

type Overview = Parameters<typeof attendanceToday>[0]
type Section = Overview['sectionCompletion']['sections'][number]

const section = (i: number, over: Partial<Section> = {}): Section => ({
  sectionId: `sec-${i}`,
  sectionNumber: 'A',
  courseName: `Homeroom ${i}`,
  studentCount: 17,
  recordedCount: 17,
  isComplete: true,
  keepsDailyRegister: true,
  ...over,
})
const completion = (sections: Section[]): Overview['sectionCompletion'] => ({ totalSections: sections.length, sectionsWithAttendance: 0, sections })
const homerooms = Array.from({ length: 26 }, (_, i) => section(i, i < 2 ? { recordedCount: 16, isComplete: false } : {}))

const day = (summary: Partial<Overview['todaySummary']> = {}, sections = homerooms): Overview => ({
  isInstructionalDay: true,
  todaySummary: {
    date: '2027-02-10', schoolId: 's1', totalStudents: 438, totalRecorded: 436, present: 406, late: 6, absent: 24, excused: 0, halfDay: 0, attendanceRate: null, ...summary,
  },
  sectionCompletion: completion(sections),
})

describe('people', () => {
  it('students and staff', () => {
    expect(studentsEnrolled({ totalEnrolled: 438 })).toEqual(known(438))
    const byRole = { teacher: { active: 30, inactive: 3 }, office: { active: 18, inactive: 1 } } as never
    expect(staffOnStaff({ byRole })).toEqual(known(48))
    expect(staffIn({ byRole, notSignedInToday: 4 })).toEqual(known(44))
    expect(staffNotIn({ notSignedInToday: 4 })).toEqual(known(4))
    expect(staffAway({ awayToday: 3 })).toEqual(known(3))
  })
  it('staff attendance off or not taken is not everyone in', () => {
    expect(staffIn({ byRole: { teacher: { active: 48, inactive: 0 } } as never })).toEqual(NOT_TAKEN)
    expect(staffAway({})).toEqual(NOT_TAKEN)
    expect(staffIn({ notSignedInToday: 0 })).toEqual(UNAVAILABLE)
  })
})

describe('attendance today', () => {
  it('in is on time and late; two are not marked', () => {
    expect(attendanceToday(day())).toEqual({ in: known(412), late: known(6), absent: known(24), notMarked: known(2), noneTaken: false })
    expect(homeroomClasses(day())).toEqual(known(26))
  })
  it('gives the same figures from a server that counts the late as present', () => {
    expect(attendanceToday(day({ present: 412 })).in).toEqual(known(412))
  })
  it('an excused student is absent; a remote one is neither in nor absent', () => {
    const { in: inSchool, absent } = attendanceToday(day({ present: 401, absent: 20, excused: 4, remote: 5 }))
    expect(inSchool).toEqual(known(407))
    expect(absent).toEqual(known(24))
  })
  it('a class nobody has started adds nobody to not marked, and a subject class never does', () => {
    const sections = [section(1, { recordedCount: 0 }), section(2, { recordedCount: 15 }), section(3, { recordedCount: 3, keepsDailyRegister: false })]
    expect(attendanceToday(day({}, sections)).notMarked).toEqual(known(2))
    expect(homeroomClasses(day({}, sections))).toEqual(known(2))
  })
  it('nothing recorded, or no school today, is not zero', () => {
    const none = { in: NOT_TAKEN, late: NOT_TAKEN, absent: NOT_TAKEN, notMarked: NOT_TAKEN }
    expect(attendanceToday(day({ totalRecorded: 0, present: 0, late: 0, absent: 0 }))).toEqual({ ...none, noneTaken: true })
    expect(attendanceToday({ ...day(), isInstructionalDay: false })).toEqual({ ...none, noneTaken: false })
  })
  it('classes the server could not read, or does not tell apart, are unavailable', () => {
    const failed: Overview = { ...day(), sectionCompletion: { ...completion([]), unavailable: true } }
    expect(attendanceToday(failed)).toMatchObject({ in: known(412), notMarked: UNAVAILABLE })
    expect(homeroomClasses(failed)).toEqual(UNAVAILABLE)
    expect(homeroomClasses(day({}, [section(1, { keepsDailyRegister: undefined })]))).toEqual(UNAVAILABLE)
    expect(homeroomClasses(day({}, []))).toEqual(known(0))
  })
})

describe('money, residence and transport', () => {
  it('late bills, with a cut-off read marked partial', () => {
    expect(lateBills({ invoicesByStatus: { overdue: 24, issued: 78 }, overdue: 143280 })).toEqual({ count: known(24), amount: known(143280) })
    expect(lateBills({ invoicesByStatus: { overdue: 24 }, overdue: 143280, truncated: true }).count).toEqual({ state: 'known', value: 24, partial: true })
    // The server always names it, so a missing one is not a zero.
    expect(lateBills({ invoicesByStatus: {}, overdue: 0 }).count).toEqual(UNAVAILABLE)
    expect(lateBills({})).toEqual({ count: UNAVAILABLE, amount: UNAVAILABLE })
  })
  it('boarders and riders leave out what is closed', () => {
    expect(boarders([{ isActive: true, occupied: 40 }, { isActive: true, occupied: 24 }, { isActive: false, occupied: 5 }])).toEqual(known(64))
    expect(riders([{ isActive: true, riderCount: 40 }, { isActive: true, riderCount: 38 }, { isActive: true, riderCount: 36 }, { isActive: false, riderCount: 9 }])).toEqual(known(114))
  })
})

describe('approvals waiting', () => {
  const counts = { staff_leave: 2, student_leave: 1, finance: 3, results_publish: 1, guardian_form: 4 }

  it('one total from the one read, forms outside it', () => {
    const waiting = approvalsWaiting({ counts, unavailable: [] }, { money: true })
    expect(waiting.total).toEqual(known(7))
    expect(waiting.groups).toEqual({ staffLeave: known(2), studentLeave: known(1), money: known(3), results: known(1) })
    expect(waiting.formsToClose).toEqual(known(4))
  })
  it('a vice principal has no money group and a total without it (R-9)', () => {
    const waiting = approvalsWaiting({ counts, unavailable: [] }, { money: false })
    expect(waiting.total).toEqual(known(4))
    expect(waiting.groups).not.toHaveProperty('money')
  })
  it('a group that could not be read is unavailable, never zero, and the total says it is partial', () => {
    const waiting = approvalsWaiting({ counts: { ...counts, finance: 0 }, unavailable: ['finance'] }, { money: true })
    expect(waiting.groups.money).toEqual(UNAVAILABLE)
    expect(waiting.total).toEqual({ state: 'known', value: 4, partial: true })
    expect(approvalsWaiting({ counts: { ...counts, finance: 0 }, unavailable: ['finance'] }, { money: false }).total).toEqual(known(4))
  })
  it('a kind this person never decides is left out, and one the school does not use is off; neither makes the total partial', () => {
    const waiting = approvalsWaiting({ counts: { ...counts, finance: 0, results_publish: 0 }, unavailable: [], notForCaller: ['results_publish'], switchedOff: ['finance'] }, { money: true })
    expect(waiting.groups).toEqual({ staffLeave: known(2), studentLeave: known(1), money: OFF })
    expect(waiting.total).toEqual(known(3))
    const none = approvalsWaiting({ counts: {}, unavailable: [], notForCaller: ['staff_leave', 'results_publish', 'student_leave', 'guardian_form'], switchedOff: ['finance'] }, { money: true })
    expect(none).toEqual({ total: OFF, groups: { money: OFF }, formsToClose: OFF })
  })
  it('nothing readable is an unavailable total', () => {
    expect(approvalsWaiting({ counts: {}, unavailable: ['staff_leave', 'student_leave', 'finance', 'results_publish'] }, { money: true }).total).toEqual(UNAVAILABLE)
  })
})
