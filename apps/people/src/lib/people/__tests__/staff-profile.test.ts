import { describe, expect, it } from 'vitest'
import type { CredentialResponseDto, LeaveRequestResponseDto } from '@aibrains/shared-types'
import { classesTaught, classesWentTo, hasAskForLeave, leaveBuckets, maskedPhone, moreItems, pageOf, paperRunningOut, schoolYearLabel, schoolYearOf, type ProfileViewer } from '../staff-profile'

const viewer = (over: Partial<ProfileViewer> = {}): ProfileViewer => ({ self: false, full: false, edit: false, decide: false, login: false, ...over })

describe('the pages one level down', () => {
  it('Teaches for anyone when they teach; the rest for those who see the confidential rows', () => {
    expect(pageOf('teaches', viewer(), true)).toBe('teaches')
    expect(pageOf('teaches', viewer({ full: true }), false)).toBeNull()
    expect(pageOf('contact', viewer(), true)).toBeNull()
    expect(pageOf('contact', viewer({ full: true }), true)).toBe('contact')
    expect(pageOf('history', viewer({ full: true }), true)).toBeNull()
  })
})

describe('More and the one job', () => {
  it('Edit first, then Record leave, Give a login, Print ID card; none on a page below or once left', () => {
    expect(moreItems(viewer({ edit: true, login: true }), false, null)).toEqual(['edit', 'record', 'login', 'card'])
    expect(moreItems(viewer({ edit: true }), false, null)).toEqual(['edit', 'record', 'card'])
    expect(moreItems(viewer({ login: true }), false, null)).toEqual(['login'])
    expect(moreItems(viewer({ edit: true }), true, null)).toEqual([])
    expect(moreItems(viewer({ edit: true }), false, 'leave')).toEqual([])
  })
  it('Ask for leave: yourself, still here, on the home or the leave page', () => {
    expect(hasAskForLeave(viewer({ self: true }), false, null)).toBe(true)
    expect(hasAskForLeave(viewer({ self: true }), false, 'leave')).toBe(true)
    expect(hasAskForLeave(viewer({ self: true }), false, 'details')).toBe(false)
    expect(hasAskForLeave(viewer({ self: true }), true, null)).toBe(false)
    expect(hasAskForLeave(viewer(), false, null)).toBe(false)
  })
})

describe('classes taught', () => {
  const section = (id: string, grade: string, sec: string, course: string | undefined, teacher: string, n = 17) => ({ sectionId: id, gradeLevel: grade, sectionNumber: sec, courseName: course, primaryTeacherId: teacher, currentEnrollment: n })
  it('one row a class, subjects joined, in grade order; homerooms (no course) are not counted (#2410)', () => {
    const rows = classesTaught([section('h', '8', 'B', undefined, 't'), section('a', '10', 'A', 'Math', 't', 18), section('b', '8', 'B', 'Math', 't'), section('c', '10', 'A', 'Science', 't', 18), section('d', '9', 'B', 'Math', 'other')], 't')
    expect(rows.map((r) => [r.label, r.subjects.join('+'), r.students, r.sectionId])).toEqual([
      ['8 B', 'Math', 17, 'b'],
      ['10 A', 'Math+Science', 18, 'a'],
    ])
  })
})

describe('leave this year', () => {
  const leave = (id: string, status: string, from: string, to: string, days: number) => ({ leaveId: id, status, startDate: from, endDate: to, totalDays: days }) as LeaveRequestResponseDto
  it('waiting, coming up and taken (newest first), with the days taken', () => {
    const b = leaveBuckets([leave('a', 'approved', '2026-12-14', '2026-12-17', 4), leave('b', 'approved', '2027-02-02', '2027-02-04', 3), leave('c', 'approved', '2027-03-23', '2027-03-25', 3), leave('d', 'pending', '2027-02-18', '2027-02-18', 1), leave('e', 'approved', '2026-05-01', '2026-05-01', 1)], '2027-02-10', '2026-08-24')
    expect([b.waiting.map((l) => l.leaveId), b.coming.map((l) => l.leaveId), b.taken.map((l) => l.leaveId), b.daysTaken]).toEqual([['d'], ['c'], ['b', 'a'], 7])
  })
})

describe('papers', () => {
  const paper = (name: string, ends?: string, reminder?: number) => ({ name, expirationDate: ends, renewalReminderDays: reminder }) as CredentialResponseDto
  it('the one that runs out next inside its reminder window', () => {
    expect(paperRunningOut([paper('Degree'), paper('License', '2027-03-23')], '2027-02-10')).toMatchObject({ name: 'License', daysLeft: 41 })
    expect(paperRunningOut([paper('License', '2027-06-23')], '2027-02-10')).toBeNull()
    expect(paperRunningOut([paper('License', '2027-01-23')], '2027-02-10')).toBeNull()
  })
})

describe('words', () => {
  it('a school year by its starting month', () => {
    expect(schoolYearLabel(schoolYearOf('2019-08-09', 8))).toBe('2019–20')
    expect(schoolYearLabel(schoolYearOf('2027-01-01', 8))).toBe('2026–27')
  })
  it('a mobile, masked', () => {
    expect(maskedPhone('(970) 555-0118')).toBe('(970) •••-0118')
    expect(maskedPhone('+1 970 555 0118')).toBe('(970) •••-0118')
    expect(maskedPhone('2079460958')).toBe('••• 0958')
    expect(maskedPhone('+44 20 7946 0958')).toBe('••• 0958')
    expect(maskedPhone('123')).toBeUndefined()
  })
})

describe('who took the classes of someone who left', () => {
  const record = (staffId: string, beginDate: string, endDate?: string) => ({ staffId, classroomPosition: 'TeacherOfRecord', beginDate, ...(endDate ? { endDate } : {}) })
  const section = (staff: ReturnType<typeof record>[], staffHistory: ReturnType<typeof record>[]) => ({ staff, staffHistory }) as unknown as Parameters<typeof classesWentTo>[0][number]
  const handed = (to: string, on: string) => section([record(to, on)], [record('left', '2019-08-01', '2026-12-31')])

  it('names the next teachers of record when every class moved on one day', () => {
    expect(classesWentTo([handed('a', '2027-01-01'), handed('b', '2027-01-01'), handed('a', '2027-01-01')], 'left')).toEqual({ staffIds: ['a', 'b'], date: '2027-01-01' })
  })

  it('says nothing while they are still on a class, when a class has no one after them, or when the days differ', () => {
    expect(classesWentTo([handed('a', '2027-01-01'), section([record('left', '2019-08-01')], [])], 'left')).toBeUndefined()
    expect(classesWentTo([handed('a', '2027-01-01'), section([], [record('left', '2019-08-01', '2026-12-31')])], 'left')).toBeUndefined()
    expect(classesWentTo([handed('a', '2027-01-01'), handed('b', '2027-01-08')], 'left')).toBeUndefined()
    expect(classesWentTo([], 'left')).toBeUndefined()
  })
})
