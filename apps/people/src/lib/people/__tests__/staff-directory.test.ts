/** The Staff directory's words (P3): last seen, today, presets, departments, search and the leave taken. */
import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import type { RegisterLine } from '../attendance'
import type { PersonRow } from '../roster'
import { dayPlaceOf } from '../staff-day'
import { activeWordOf, classesOf, dayWordOf, departmentsOf, inDepartment, inPreset, lastSeenOf, leaveThisYear, maskMobile, matchesSearch, presetCounts, joinedSchoolYear } from '../staff-directory'

const TZ = 'Asia/Kathmandu'
const NOON = Date.parse('2026-11-27T06:15:00Z') // 12:00 in Kathmandu
const ago = (min: number, from = NOON) => new Date(from - min * 60_000).toISOString()

const row = (over: Partial<Omit<PersonRow, 'staff'>> & { staff?: Record<string, unknown> } = {}) =>
  ({
    id: 'p',
    name: 'Sita Adhikari',
    login: 'active',
    today: { kind: 'working' },
    teaching: { classrooms: [], students: 0, periods: null },
    ...over,
    staff: { userId: 'u', role: 'teacher', ...(over.staff ?? {}) },
  }) as unknown as PersonRow

const seen = (lastSeenAt: string | undefined, now = NOON, r = row()) => lastSeenOf({ item: lastSeenAt ? { userId: 'u', lastSeenAt } : undefined, row: r, now, timeZone: TZ })

describe('last seen', () => {
  it('reads the buckets on the school clock', () => {
    expect(seen(ago(0.5))).toEqual({ kind: 'now' })
    expect(seen(ago(12))).toEqual({ kind: 'minutes', n: 12 })
    expect(seen(ago(70))).toEqual({ kind: 'hour' })
    expect(seen('2026-11-27T02:25:00Z')).toEqual({ kind: 'morning', at: '2026-11-27T02:25:00Z' })
    expect(seen('2026-11-27T07:45:00Z', Date.parse('2026-11-27T12:15:00Z'))).toEqual({ kind: 'today', at: '2026-11-27T07:45:00Z' })
    expect(seen('2026-11-26T15:57:00Z')).toEqual({ kind: 'night', at: '2026-11-26T15:57:00Z' })
    expect(seen('2026-11-26T12:30:00Z')).toEqual({ kind: 'yesterday', at: '2026-11-26T12:30:00Z' })
    expect(seen('2026-11-14T05:00:00Z')).toEqual({ kind: 'since', day: '2026-11-14' })
  })

  it('falls back to the band, then to the login', () => {
    expect(lastSeenOf({ item: { userId: 'u', band: 'week', coarse: true }, row: row(), now: NOON, timeZone: TZ })).toEqual({ kind: 'band', band: 'week' })
    expect(seen(undefined, NOON, row({ login: 'none', staff: { userId: undefined } }))).toEqual({ kind: 'noLogin' })
    expect(seen(undefined, NOON, row({ login: 'invited' }))).toEqual({ kind: 'invited' })
    expect(seen(undefined, NOON, row({ login: 'invited', staff: { userId: undefined } }))).toEqual({ kind: 'noLogin' })
    expect(seen(undefined, NOON, row({ login: 'disabled' }))).toEqual({ kind: 'off' })
    expect(seen(undefined, NOON, row())).toEqual({ kind: 'notYet' })
  })
})

const line = (over: Partial<RegisterLine>): RegisterLine => ({ row: row(), status: 'present', saved: true, ...over }) as RegisterLine

describe('today', () => {
  it('reads the saved staff attendance, and before that only leave is known', () => {
    expect(dayWordOf(line({}), true)).toEqual({ kind: 'in' })
    expect(dayWordOf(line({ status: 'late', checkIn: '10:25' }), true)).toEqual({ kind: 'late', at: '10:25' })
    expect(dayWordOf(line({ status: 'half_day', checkIn: '13:00' }), true)).toEqual({ kind: 'half', at: '13:00' })
    expect(dayWordOf(line({ status: 'on_leave' }), true)).toEqual({ kind: 'leave' })
    expect(dayWordOf(line({ saved: false }), true)).toEqual({ kind: 'unmarked' })
    expect(dayWordOf(line({ saved: false, status: 'on_leave', leave: {} as LeaveRequestResponseDto }), true)).toEqual({ kind: 'leave' })
    expect(dayWordOf(line({}), false)).toEqual({ kind: 'plain' })
  })

  it('counts each preset over the same rows, Can’t sign in by login', () => {
    const rows = [row({ id: 'a' }), row({ id: 'b', today: { kind: 'leave' } as PersonRow['today'] }), row({ id: 'c', login: 'none' })]
    expect(presetCounts(rows, (r) => dayPlaceOf(r, { kind: 'plain' }), ['in', 'leave', 'cantSignIn'])).toEqual({ '': 3, in: 2, leave: 1, cantSignIn: 1 })
    expect(inPreset(rows[0], dayPlaceOf(rows[0], { kind: 'unmarked' }), 'unmarked')).toBe(true)
    expect(inPreset(rows[0], dayPlaceOf(rows[0], { kind: 'late' }), 'in')).toBe(true)
  })
})

describe('departments, classes and search', () => {
  const sita = row({ id: 's', staff: { departmentId: 'd1', departmentName: 'Science', title: 'Mathematics' }, teaching: { classrooms: [{ sectionId: '1', sectionIdentifier: '9 A' }, { sectionId: '2', gradeLevel: '10', sectionNumber: 'B' }, { sectionId: '3', sectionIdentifier: '9 A' }], students: 0, periods: null } })
  const ram = row({ id: 'r', name: 'Ram KC', staff: { departmentName: 'Arts' } })

  it('lists each department once, by name, and nothing when no one has one', () => {
    expect(departmentsOf([sita, ram])).toEqual([{ value: 'Arts', label: 'Arts' }, { value: 'd1', label: 'Science' }])
    expect(inDepartment(sita, 'd1')).toBe(true)
    expect(inDepartment(ram, 'Arts')).toBe(true)
    expect(departmentsOf([row()])).toEqual([])
  })

  it('names each class once and finds people by name, job or class', () => {
    expect(classesOf(sita)).toEqual(['9 A', '10 B'])
    expect(matchesSearch(sita, '10 b', 'Teacher')).toBe(true)
    expect(matchesSearch(sita, 'teach', 'Teacher')).toBe(true)
    expect(matchesSearch(sita, 'math', 'Teacher')).toBe(true)
    expect(matchesSearch(ram, 'sita', 'Teacher')).toBe(false)
  })

  it('masks the mobile as leaders see it', () => {
    expect(maskMobile('98610 20118')).toBe('986•• ••• 118')
    expect(maskMobile('(970) 555-0118')).toBe('(970) •••-0118')
    expect(maskMobile('+1 970 555 0118')).toBe('(970) •••-0118')
    expect(maskMobile(undefined)).toBeUndefined()
  })
})

describe('leave this year', () => {
  const leave = (over: Partial<LeaveRequestResponseDto>) => ({ leaveId: 'x', staffId: 's', durationType: 'full_day', status: 'approved', ...over }) as LeaveRequestResponseDto
  it('counts school days taken and approved ahead, never an allowance', () => {
    const out = leaveThisYear(
      [
        leave({ leaveType: 'sick', startDate: '2026-11-02', endDate: '2026-11-03' }),
        leave({ leaveType: 'personal', startDate: '2026-10-01', endDate: '2026-10-01' }),
        leave({ leaveType: 'personal', startDate: '2026-12-01', endDate: '2026-12-02' }),
        leave({ leaveType: 'sick', startDate: '2026-11-10', endDate: '2026-11-10', status: 'rejected' }),
      ],
      { from: '2026-04-14', to: '2027-04-13', today: '2026-11-27', schoolDays: [0, 1, 2, 3, 4, 5] },
    )
    expect(out).toEqual({ taken: 3, ahead: 2 })
  })
})

describe('a colleague’s Active word (R-64)', () => {
  const active = (lastSeenAt: string | undefined, band?: 'today' | 'week' | 'older' | 'never') => activeWordOf({ userId: 'u', lastSeenAt, band }, NOON, TZ)

  it('is coarse: on now, earlier today, yesterday, not recently', () => {
    expect(active(ago(0.5))).toBe('now')
    expect(active(ago(12))).toBe('earlier')
    expect(active(ago(70))).toBe('earlier')
    expect(active('2026-11-27T02:25:00Z')).toBe('earlier')
    expect(active('2026-11-26T15:57:00Z')).toBe('yesterday')
    expect(active('2026-11-26T12:30:00Z')).toBe('yesterday')
    expect(active('2026-11-14T05:00:00Z')).toBe('notRecently')
  })

  it('reads the band when there is no time, and says Not on EdForge for never', () => {
    expect(active(undefined, 'today')).toBe('earlier')
    expect(active(undefined, 'week')).toBe('notRecently')
    expect(active(undefined, 'never')).toBe('notOn')
  })

  it('has no word for someone the read left out', () => {
    expect(activeWordOf(undefined, NOON, TZ)).toBeUndefined()
  })
})

describe('the school year someone joined', () => {
  const year = { startDate: '2026-08-17', endDate: '2027-06-04' }
  it('counts a summer hire with the year about to start, and a spring hire with the year running', () => {
    expect(joinedSchoolYear('2019-07-01', year)).toBe(2019)
    expect(joinedSchoolYear('2019-08-06', year)).toBe(2019)
    expect(joinedSchoolYear('2020-05-20', year)).toBe(2019)
  })
  it('says nothing for a school year inside one calendar year, or unread', () => {
    expect(joinedSchoolYear('2019-07-01', { startDate: '2026-01-05', endDate: '2026-12-11' })).toBeUndefined()
    expect(joinedSchoolYear('2019-07-01', undefined)).toBeUndefined()
  })
})
