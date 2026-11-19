import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CLASSROOM_PENDING, classroomBackendPending, evaluateClassroomChecks, type ClassroomCheckInput } from './classroom-checks'
import type { SectionLike } from './classroom-rules'
import { resetBackendPendingForTest } from './backend-pending'

const toastInfo = vi.hoisted(() => vi.fn())
const toastDismiss = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast: { info: toastInfo, dismiss: toastDismiss } }))

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri']
const Y = 'year-2083'
const sections: SectionLike[] = [
  {
    sectionId: 'math-8a',
    courseId: 'math8',
    academicYearId: Y,
    sectionNumber: '8A',
    courseName: 'Maths',
    primaryTeacherId: 't-sharma',
    meetings: [{ dayId: 'sun', periodId: 'p3' }],
    isActive: true,
  },
  {
    sectionId: 'nep-7b',
    courseId: 'nep7',
    academicYearId: Y,
    sectionNumber: '7B',
    courseName: 'Nepali',
    primaryTeacherId: 't-other',
    locationId: 'room-204',
    meetings: [{ dayId: 'tue', periodId: 'p5' }],
    isActive: true,
  },
  { sectionId: 'sci-7a', courseId: 'sci7', academicYearId: Y, sectionNumber: '7A', primaryTeacherId: 't-other', isActive: true },
]

const base: ClassroomCheckInput = {
  mode: 'create',
  draft: {
    courseId: 'sci7',
    academicYearId: Y,
    sectionNumber: '7B',
    primaryTeacherId: 't-sharma',
    coTeacherIds: [],
    locationId: 'room-204',
    maxEnrollment: 30,
    meetings: [
      { dayId: 'mon', periodId: 'p1' },
      { dayId: 'wed', periodId: 'p1' },
    ],
  },
  sections,
  schoolDays: DAYS,
  course: { courseName: 'Science 7', isActive: true, periodsPerWeek: 2 },
  yearStatus: 'active',
  roomSeats: 30,
  staffNames: { 't-sharma': 'Ms Sharma', 't-other': 'Mr Thapa' },
  dayLabels: { sun: 'Sunday', tue: 'Tuesday' },
  periodLabels: { p3: 'Period 3', p5: 'Period 5' },
}
const byId = (input: ClassroomCheckInput) => Object.fromEntries(evaluateClassroomChecks(input).map((c) => [c.id, c]))
const withDraft = (draft: Partial<ClassroomCheckInput['draft']>, rest: Partial<ClassroomCheckInput> = {}) => ({
  ...base,
  ...rest,
  draft: { ...base.draft, ...draft },
})

describe('evaluateClassroomChecks', () => {
  it('passes a clean draft and lists the server check as pending', () => {
    const checks = byId(base)
    expect(checks.course).toMatchObject({ status: 'ok', key: 'courseActive', values: { course: 'Science 7' } })
    expect(checks.year).toMatchObject({ status: 'ok', key: 'yearOpen' })
    expect(checks.identifier).toMatchObject({ status: 'ok', key: 'identifierFree', values: { identifier: '7B' } })
    expect(checks.staff.status).toBe('ok')
    expect(checks.teacherClash).toMatchObject({ status: 'ok', key: 'teacherFree' })
    expect(checks.roomClash).toMatchObject({ status: 'ok', key: 'roomFree' })
    expect(checks.capacity).toMatchObject({ status: 'ok', key: 'capacityOk' })
    expect(checks.meetings).toMatchObject({ status: 'ok', key: 'meetingsPlaced', values: { placed: '2' } })
    expect(checks.load).toMatchObject({ status: 'ok', key: 'loadOk', values: { limit: '30' } })
    expect(checks.server.status).toBe('pending')
    expect(checks.identifierLock).toBeUndefined()
  })

  it('shows what is not chosen yet as pending', () => {
    const checks = byId(
      withDraft({ courseId: undefined, academicYearId: undefined, sectionNumber: '', primaryTeacherId: undefined, locationId: '', maxEnrollment: '', meetings: [] }, { course: undefined }),
    )
    for (const id of ['course', 'year', 'identifier', 'staff', 'teacherClash', 'roomClash', 'capacity', 'meetings'])
      expect(checks[id].status, id).toBe('pending')
    expect(checks.load).toBeUndefined()
  })

  it('blocks an inactive course and a closed year', () => {
    const checks = byId({ ...base, course: { ...base.course, isActive: false }, yearStatus: 'completed' })
    expect(checks.course).toMatchObject({ status: 'error', key: 'courseInactive' })
    expect(checks.year).toMatchObject({ status: 'error', key: 'yearClosed', values: { status: 'completed' } })
  })

  it('blocks a taken identifier and suggests the next free one', () => {
    expect(byId(withDraft({ sectionNumber: '7a' })).identifier).toMatchObject({
      status: 'error',
      key: 'identifierTaken',
      values: { identifier: '7a', suggestion: 'Science 7 A' },
    })
  })

  it('names the teacher, the other classroom and the time of a clash', () => {
    const checks = byId(withDraft({ meetings: [{ dayId: 'sun', periodId: 'p3' }, { dayId: 'tue', periodId: 'p5' }] }))
    expect(checks.teacherClash).toMatchObject({
      status: 'error',
      key: 'teacherClash',
      values: { teacher: 'Ms Sharma', classroom: '8A Maths', day: 'Sunday', period: 'Period 3', more: '0' },
    })
    expect(checks.roomClash).toMatchObject({
      status: 'error',
      key: 'roomClash',
      values: { classroom: '7B Nepali', day: 'Tuesday', period: 'Period 5' },
    })
  })

  it('blocks the teacher of record listed as a co-teacher', () => {
    expect(byId(withDraft({ coTeacherIds: ['t-sharma'] })).staff).toMatchObject({
      status: 'error',
      key: 'staffDuplicate',
      values: { names: 'Ms Sharma' },
    })
  })

  it('blocks capacity under enrollment and warns over the room seats', () => {
    expect(byId({ ...base, mode: 'edit', enrolled: 32 }).capacity).toMatchObject({ status: 'error', key: 'capacityBelowEnrollment', values: { enrolled: '32' } })
    expect(byId(withDraft({ maxEnrollment: 35 })).capacity).toMatchObject({ status: 'warn', key: 'capacityOverSeats', values: { seats: '30', capacity: '35' } })
  })

  it('warns when the week does not match the course', () => {
    expect(byId({ ...base, course: { ...base.course, periodsPerWeek: 6 } }).meetings).toMatchObject({
      status: 'warn',
      key: 'meetingsUnder',
      values: { placed: '2', target: '6' },
    })
  })

  it('warns per teacher over the weekly load limit', () => {
    const busyTeacher: SectionLike = {
      sectionId: 'heavy',
      courseId: 'eng',
      academicYearId: Y,
      sectionNumber: '9A',
      primaryTeacherId: 't-sharma',
      meetings: Array.from({ length: 30 }, (_, i) => ({ dayId: DAYS[i % 6], periodId: `x${i}` })),
      isActive: true,
    }
    const checks = byId({ ...base, sections: [...sections, busyTeacher] })
    expect(checks.load).toBeUndefined()
    expect(checks['load-t-sharma']).toMatchObject({ status: 'warn', key: 'loadOver', values: { teacher: 'Ms Sharma', periods: '33', limit: '30' } })
  })

  it('on edit, skips the year check, excludes itself and waits on the identifier lock', () => {
    const checks = byId({ ...base, mode: 'edit', selfId: 'sci-7a', draft: { ...base.draft, sectionNumber: '7A' } })
    expect(checks.year).toBeUndefined()
    expect(checks.identifier.status).toBe('ok')
    expect(checks.identifierLock).toMatchObject({ status: 'pending', key: 'identifierLockPending' })
  })
})

describe('classroomBackendPending', () => {
  beforeEach(() => {
    resetBackendPendingForTest()
    toastInfo.mockClear()
    toastDismiss.mockClear()
  })

  it('logs every endpoint of a feature and toasts once', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    classroomBackendPending('checks')
    classroomBackendPending('checks')
    expect(info).toHaveBeenCalledWith('[backend-pending] Classroom checks on the server: POST /academics/sections/check')
    expect(toastInfo).toHaveBeenCalledTimes(1)
    info.mockRestore()
  })

  it('answers every click with a fresh toast for a button that does nothing yet', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    toastInfo.mockReturnValueOnce('t1').mockReturnValueOnce('t2')
    classroomBackendPending('roster', { everyClick: true })
    classroomBackendPending('roster', { everyClick: true })
    expect(toastInfo).toHaveBeenCalledTimes(2)
    expect(toastInfo).toHaveBeenLastCalledWith('Roster PDF: waiting on the backend', {
      description: 'GET /academics/sections/:id/roster.pdf',
    })
    expect(toastDismiss).toHaveBeenCalledTimes(1)
    expect(toastDismiss).toHaveBeenCalledWith('t1')
    info.mockRestore()
  })

  it('covers every feature the plan stubs', () => {
    expect(Object.keys(CLASSROOM_PENDING).sort()).toEqual(
      ['availability', 'checks', 'close', 'effectiveDate', 'environment', 'impact', 'meetings', 'move', 'roster', 'staffRoles'].sort(),
    )
  })
})
