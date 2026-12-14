import { describe, expect, it } from 'vitest'
import { cantSignIn } from '../list-filters'
import type { LeaveRequestResponseDto, StaffResponseDto } from '@aibrains/shared-types'
import {
  buildRoster,
  defaultSchoolDays,
  filterRoster,
  leaveSeries,
  leaveTypeKey,
  offeredLeaveTypes,
  personLeave,
  personRow,
  rosterCounts,
  suggestedSignInRole,
  staffCode,
  teachingByStaff,
  validateAttendanceSearch,
  validateLeaveSearch,
  validateProfileSearch,
  validateStaffSearch,
  workingDaysOff,
  familyOf,
  isSchoolClosed,
  knownHireDate,
  normalizeSchoolDays,
} from '..'

const SCHOOL = 'sch-1'
const TODAY = '2026-11-27'

let n = 0
function staff(over: Partial<StaffResponseDto> = {}): StaffResponseDto {
  n += 1
  return {
    staffId: `s${n}`,
    staffUniqueId: `ID${n}`,
    tenantId: 't',
    firstName: `First${n}`,
    lastSurname: 'Rai',
    email: `p${n}@school.np`,
    phone: '98510 00000',
    birthDate: '1990-01-01',
    primarySchoolId: SCHOOL,
    role: 'admin_staff',
    employmentType: 'full_time',
    employmentStatus: 'active',
    hireDate: '2020-04-01',
    status: 'active',
    accessStatus: 'active',
    createdAt: 'x',
    updatedAt: 'x',
    ...over,
  } as StaffResponseDto
}

function leave(over: Partial<LeaveRequestResponseDto>): LeaveRequestResponseDto {
  return {
    leaveId: `l${n++}`,
    staffId: 's0',
    staffName: 'X',
    tenantId: 't',
    schoolId: SCHOOL,
    leaveType: 'sick',
    startDate: TODAY,
    endDate: TODAY,
    durationType: 'full_day',
    totalDays: 1,
    status: 'approved',
    createdAt: 'x',
    updatedAt: 'x',
    ...over,
  } as LeaveRequestResponseDto
}

describe('leave helpers', () => {
  it('puts each leave type on a chart series, never a status colour', () => {
    expect(leaveSeries('sick')).toBe('sick')
    expect(leaveSeries('personal')).toBe('casual')
    expect(leaveSeries('maternity')).toBe('long')
    expect(leaveSeries('professional_development')).toBe('training')
    expect(leaveSeries('jury_duty')).toBe('other')
  })

  it('offers PABSON its own types with its own words, and keeps FMLA away from it', () => {
    expect(offeredLeaveTypes('PABSON')).not.toContain('family_medical')
    expect(offeredLeaveTypes('PABSON')[0]).toBe('personal')
    expect(leaveTypeKey('personal', 'PABSON')).toBe('leaveTypes.pabson.personal')
    expect(leaveTypeKey('personal', 'GENERIC')).toBe('leaveTypes.personal')
    expect(leaveTypeKey('sick', 'PABSON')).toBe('leaveTypes.sick')
  })

  it('counts working days only, a half day as 0.5, and clips to the range', () => {
    const sunFri = defaultSchoolDays('PABSON')
    // Thu 2026-11-26 to Sun 2026-11-29: Thu, Fri, (Sat off), Sun.
    expect(workingDaysOff({ startDate: '2026-11-26', endDate: '2026-11-29' }, sunFri)).toBe(3)
    expect(workingDaysOff({ startDate: '2026-11-27', endDate: '2026-11-27', durationType: 'half_day_pm' }, sunFri)).toBe(0.5)
    expect(workingDaysOff({ startDate: '2026-11-20', endDate: '2026-12-10' }, sunFri, '2026-12-01', '2026-12-31')).toBe(9)
    expect(defaultSchoolDays('GENERIC')).toEqual([1, 2, 3, 4, 5])
  })

  it('counts a leave on the weekly day off as no working day', () => {
    const sunFri = normalizeSchoolDays([0, 1, 2, 3, 4, 5])
    expect(workingDaysOff({ startDate: '2026-11-28', endDate: '2026-11-28' }, sunFri)).toBe(0)
    expect(workingDaysOff({ startDate: '2026-11-28', endDate: '2026-11-28' }, normalizeSchoolDays(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday']))).toBe(0)
  })

  it('reads school days as 0 = Sunday, from numbers, 7 or day names', () => {
    expect(normalizeSchoolDays(['Monday', 'friday', 7, 3, 3, 'nope'])).toEqual([0, 1, 3, 5])
    expect(normalizeSchoolDays(undefined)).toEqual([])
  })

  it('is closed on the weekly day off, a holiday or a non-instructional day', () => {
    const sunFri = defaultSchoolDays('PABSON')
    expect(isSchoolClosed('2026-11-28', sunFri)).toBe(true)
    expect(isSchoolClosed('2026-11-27', sunFri)).toBe(false)
    expect(isSchoolClosed('2026-11-27', sunFri, { isHoliday: true })).toBe(true)
    expect(isSchoolClosed('2026-11-27', sunFri, { isInstructionalDay: false })).toBe(true)
    expect(isSchoolClosed('2026-11-27', sunFri, { isHoliday: false, isInstructionalDay: true })).toBe(false)
  })
})

describe('hire date', () => {
  it('treats a hire date on the day the record was created as unknown, so not new', () => {
    const imported = staff({ hireDate: '2026-11-20', createdAt: '2026-11-20T08:00:00.000Z' })
    const real = staff({ hireDate: '2026-10-01', createdAt: '2026-11-20T08:00:00.000Z' })
    expect(knownHireDate(imported)).toBeUndefined()
    expect(knownHireDate(real)).toBe('2026-10-01')
    const rows = buildRoster({ staff: [imported, real], schoolId: SCHOOL, today: TODAY, yearStart: '2026-04-01' })
    expect(rows.find((r) => r.id === imported.staffId)!.isNew).toBe(false)
    expect(rows.find((r) => r.id === real.staffId)!.isNew).toBe(true)
  })
})

describe('jobs', () => {
  it('suggests a sign-in role from the job and groups jobs in families', () => {
    expect(suggestedSignInRole('substitute')).toBe('Teacher')
    expect(suggestedSignInRole('vice_principal')).toBe('VicePrincipal')
    expect(suggestedSignInRole('librarian')).toBe('Staff')
    expect(familyOf('nurse')).toBe('care')
    expect(familyOf('principal')).toBe('leadership')
  })
})

describe('staffCode', () => {
  it('shows the staff ID people read, never a UUID', () => {
    expect(staffCode({ staffId: 'x', staffUniqueId: 'BM6414' })).toBe('BM6414')
    expect(staffCode({ staffId: '11e3bdca-7051-4c1e-9d2a-7f0b5c3e2a10', staffUniqueId: '11e3bdca-7051-4c1e-9d2a-7f0b5c3e2a10' })).toBeUndefined()
    expect(staffCode({ staffId: 'abc', staffUniqueId: 'abc' })).toBeUndefined()
    expect(staffCode({ staffId: 'x', staffUniqueId: '' })).toBeUndefined()
  })
})

describe('teachingByStaff', () => {
  it('counts current classroom staff, falls back to the legacy teacher ids, and sums weekly meetings', () => {
    const m = teachingByStaff([
      { sectionId: 'a', staff: [{ staffId: 't1' }, { staffId: 't2', endDate: '2026-01-01' }], meetings: [{ dayOfWeek: 1, classPeriodId: 'p' }, { dayOfWeek: 2, classPeriodId: 'p' }] },
      { sectionId: 'b', primaryTeacherId: 't1', coTeacherIds: ['t3'] },
    ])
    expect(m.get('t1')?.classrooms.map((s) => s.sectionId)).toEqual(['a', 'b'])
    expect(m.get('t1')?.periods).toBe(2)
    expect(m.get('t2')).toBeUndefined()
    expect(m.get('t3')?.periods).toBeNull()
  })
})

describe('buildRoster and rosterCounts', () => {
  const teacher = staff({ role: 'teacher' })
  const sick = staff({ role: 'teacher' })
  const longLeave = staff({ role: 'teacher' })
  const suspended = staff({ employmentStatus: 'suspended', accessStatus: 'disabled' })
  const leftStillIn = staff({ employmentStatus: 'terminated', accessStatus: 'active', terminationDate: '2026-10-23' })
  const leftOff = staff({ employmentStatus: 'resigned', accessStatus: 'disabled' })
  const noLogin = staff({ accessStatus: 'none', hireDate: '2026-11-13' })
  const invited = staff({ accessStatus: 'invited' })
  const noPhone = staff({ phone: undefined })
  const archived = staff({ employmentStatus: 'retired', archivedAt: '2026-01-01' })
  const twinA = staff({ firstName: 'Sita', lastSurname: 'Thapa' })
  const twinB = staff({ firstName: 'Sita', lastSurname: 'Thapa' })

  const rows = buildRoster({
    staff: [teacher, sick, longLeave, suspended, leftStillIn, leftOff, noLogin, invited, noPhone, archived, twinA, twinB],
    schoolId: SCHOOL,
    today: TODAY,
    yearStart: '2026-04-14',
    leaves: [
      leave({ staffId: sick.staffId, startDate: '2026-11-26', endDate: '2026-11-27' }),
      leave({ staffId: sick.staffId, status: 'pending', startDate: '2026-12-09', endDate: '2026-12-10' }),
      leave({ staffId: longLeave.staffId, leaveType: 'maternity', startDate: '2026-09-01', endDate: '2026-12-15' }),
      leave({ staffId: teacher.staffId, status: 'pending', startDate: TODAY, endDate: TODAY }),
    ],
    sections: [{ sectionId: 'x', primaryTeacherId: sick.staffId }],
  })
  const row = (s: StaffResponseDto) => rows.find((r) => r.id === s.staffId)!

  it('leaves archived people out and tells same-name people apart', () => {
    expect(rows.find((r) => r.id === archived.staffId)).toBeUndefined()
    expect(row(twinA).sameName).toBe(1)
    expect(row(teacher).sameName).toBe(0)
  })

  it('reads today from approved leave only, long leave apart', () => {
    expect(row(sick).today.kind).toBe('leave')
    expect(row(longLeave).today.kind).toBe('long')
    expect(row(teacher).today.kind).toBe('working')
    expect(row(teacher).waiting?.status).toBe('pending')
    expect(row(suspended).today.kind).toBe('suspended')
    expect(row(leftStillIn).today).toEqual({ kind: 'left', status: 'terminated', on: '2026-10-23' })
  })

  it('counts readiness, with classrooms only for teachers', () => {
    expect(row(sick).readiness).toEqual({ record: true, job: true, login: true, classrooms: true })
    expect([row(teacher).ready, row(teacher).readyOf]).toEqual([3, 4])
    expect(row(noPhone).readiness.classrooms).toBeNull()
    expect([row(noPhone).ready, row(noPhone).readyOf]).toEqual([2, 3])
  })

  it('gives each person at most one flag, in priority order', () => {
    expect(row(leftStillIn).flag).toBe('leftlogin')
    expect(row(leftOff).flag).toBeUndefined()
    expect(row(noLogin).flag).toBe('nologin')
    expect(row(invited).flag).toBe('invited')
    expect(row(teacher).flag).toBe('noroom')
    expect(row(noPhone).flag).toBe('nophone')
    expect(row(suspended).flag).toBeUndefined()
  })

  it('gives each person every flag that applies, so counts and the flag filter use membership', () => {
    const quiet = staff({ role: 'teacher', accessStatus: 'none', phone: undefined })
    const invitedTeacher = staff({ role: 'teacher', accessStatus: 'invited' })
    const more = buildRoster({ staff: [quiet, invitedTeacher, leftStillIn], schoolId: SCHOOL, today: TODAY })
    const of = (s: StaffResponseDto) => more.find((r) => r.id === s.staffId)!
    expect(of(quiet).flags).toEqual(['nologin', 'noroom', 'nophone'])
    expect(of(quiet).flag).toBe('nologin')
    expect(of(invitedTeacher).flags).toEqual(['invited', 'noroom'])
    expect(of(leftStillIn).flags).toEqual(['leftlogin'])
    expect(rosterCounts(more).flags).toEqual({ leftlogin: 1, nologin: 1, invited: 1, noroom: 2, nophone: 1 })
    expect(filterRoster(more, { flag: 'noroom' }).map((r) => r.id).sort()).toEqual([quiet.staffId, invitedTeacher.staffId].sort())
    expect(filterRoster(more, { flag: 'nophone' }).map((r) => r.id)).toEqual([quiet.staffId])
  })

  it('makes the figures agree', () => {
    const c = rosterCounts(rows)
    expect(c.onStaff).toBe(9)
    expect(c.left).toBe(2)
    expect(c.away).toBe(2)
    expect(c.suspended).toBe(1)
    expect(c.working + c.away + c.suspended).toBe(c.onStaff)
    expect(c.isNew).toBe(1)
    expect(c.cantSignIn).toBe(c.login.none + c.login.invited + c.login.disabled)
    // The Staff list's Can't sign in chip counts the same people (S3-15).
    expect(c.cantSignIn).toBe(rows.filter((r) => r.onStaff && cantSignIn(r)).length)
    expect(c.flags).toEqual({ leftlogin: 1, nologin: 1, invited: 1, noroom: 2, nophone: 1 })
    expect(c.load).toEqual([2, 1, 0, 0, 0])
  })

  it('leaves 2-step unknown unless an account says whether it is on', () => {
    const withAccounts = (mfa?: boolean | null) =>
      rosterCounts(
        buildRoster({
          staff: [{ ...teacher, userId: 'u1' }],
          schoolId: SCHOOL,
          today: TODAY,
          accounts: new Map([['u1', { roles: [], ...(mfa !== undefined && { mfaEnabled: mfa }) }]]),
        }),
      ).mfaOn
    expect(rosterCounts(rows).mfaOn).toBeNull()
    expect(withAccounts()).toBeNull()
    expect(withAccounts(true)).toBe(1)
    expect(withAccounts(false)).toBe(0)
    // R4B-6: null is the sign-in service not knowing, not off.
    expect(withAccounts(null)).toBeNull()
  })

  it('filters by chip, flag, search and job, and sorts', () => {
    expect(filterRoster(rows, {}).length).toBe(9)
    expect(filterRoster(rows, { chip: 'left' }).map((r) => r.id).sort()).toEqual([leftStillIn.staffId, leftOff.staffId].sort())
    expect(filterRoster(rows, { flag: 'nologin' }).map((r) => r.id)).toEqual([noLogin.staffId])
    expect(filterRoster(rows, { text: 'sita' }).length).toBe(2)
    expect(filterRoster(rows, { job: 'teacher' }).length).toBe(3)
    expect(filterRoster(rows, { sort: 'joined' })[0].id).toBe(noLogin.staffId)
    // Needs a look first (P-2 Staff): who can't sign in first (no login, then invited), then left-but-signs-in, then suspended.
    expect(filterRoster(rows, {}).map((r) => r.id).slice(0, 3)).toEqual([noLogin.staffId, invited.staffId, suspended.staffId])
    expect(filterRoster(rows, { login: 'invited' }).map((r) => r.id)).toEqual([invited.staffId])
  })
})

describe('URL state', () => {
  it('keeps known values and drops the rest', () => {
    expect(validateStaffSearch({ chip: 'left', flag: 'bogus', login: 'invited', page: '3', size: '50', sort: 'ready', view: 'cards', q: 'sita ' })).toEqual({
      q: 'sita ', chip: 'left', flag: undefined, job: undefined, login: 'invited', sort: 'ready', view: 'cards', sel: undefined, page: 3, size: 50,
    })
    // The older "Show N more" count is gone; page 1 and 25 rows stay out of the URL.
    expect(validateStaffSearch({ shown: '30', page: '1', size: '25', view: 'grid' })).toEqual(expect.objectContaining({ page: undefined, size: undefined, view: undefined }))
    expect(validateStaffSearch({ shown: '30' })).not.toHaveProperty('shown')
    expect(validateProfileSearch({ tab: 'access' })).toEqual({ tab: 'access' })
    expect(validateProfileSearch({ tab: 'security' })).toEqual({ tab: 'access' })
    expect(validateProfileSearch({ tab: 'bogus' })).toEqual({ tab: undefined })
    expect(validateLeaveSearch({ f: 'exam', day: '2026-12-09', month: 'nope', rec: '1', who: 'st-1' })).toMatchObject({ f: undefined, day: '2026-12-09', month: undefined, rec: true, who: 'st-1' })
    // Marking staff attendance is its own mode (D6); anything else is the day list.
    expect(validateAttendanceSearch({ mode: 'mark', date: '2026-12-01', filters: 'status:in' })).toEqual({ mode: 'mark', date: '2026-12-01', q: undefined, filters: 'status:in' })
    expect(validateAttendanceSearch({ mode: 'edit', date: 'soon' })).toMatchObject({ mode: undefined, date: undefined })
  })

})

describe('personRow and personLeave (S3-19): one row for a staff record, phone and desktop', () => {
  it('is the roster row when the person is on the roster', () => {
    const anita = staff()
    const rows = buildRoster({ staff: [anita], schoolId: SCHOOL, today: TODAY })
    expect(personRow(rows, anita, { schoolId: SCHOOL, today: TODAY })).toBe(rows[0])
  })

  it('builds a row from the record otherwise, with the leave known for them', () => {
    const away = staff()
    const sick = leave({ staffId: away.staffId })
    const someoneElse = leave({ staffId: 'other' })
    const row = personRow([], away, { schoolId: SCHOOL, today: TODAY, leaves: [sick, someoneElse] })
    expect(row.id).toBe(away.staffId)
    expect(row.today.kind).toBe('leave')
    expect(personRow([], away, { schoolId: SCHOOL, today: TODAY }).today.kind).toBe('working')
  })

  it('takes their own leave read first, then the school\'s, once each', () => {
    const own = leave({ staffId: 'p1', status: 'approved' })
    const sameFromSchool = { ...own, status: 'pending' } as LeaveRequestResponseDto
    const more = leave({ staffId: 'p1' })
    const notTheirs = leave({ staffId: 'p2' })
    const out = personLeave('p1', [own], [sameFromSchool, more, notTheirs])
    expect(out.map((l) => l.leaveId)).toEqual([own.leaveId, more.leaveId])
    expect(out[0].status).toBe('approved')
    expect(personLeave('p1', undefined, undefined)).toEqual([])
  })
})
