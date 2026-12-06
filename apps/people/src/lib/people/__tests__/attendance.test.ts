import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto, StaffResponseDto } from '@aibrains/shared-types'
import { buildRegister, buildRoster, dayStatusOf, inToday, markedCounts, registerCounts, toEntries } from '..'

const DATE = '2026-11-27'
const s = (id: string, over: Partial<StaffResponseDto> = {}) =>
  ({ staffId: id, staffUniqueId: id, firstName: id, lastSurname: 'Rai', email: `${id}@x.np`, role: 'teacher', employmentType: 'full_time', employmentStatus: 'active', hireDate: '2020-01-01', primarySchoolId: 'sch', accessStatus: 'active', ...over }) as StaffResponseDto
const l = (staffId: string, over: Partial<LeaveRequestResponseDto> = {}) =>
  ({ leaveId: staffId, staffId, staffName: staffId, leaveType: 'sick', startDate: DATE, endDate: DATE, durationType: 'full_day', totalDays: 1, status: 'approved', ...over }) as LeaveRequestResponseDto

const leaves = [l('anita'), l('pooja', { durationType: 'half_day_pm' }), l('ram', { status: 'pending' })]
const rows = buildRoster({
  staff: [s('anita'), s('pooja'), s('ram'), s('kamala', { employmentStatus: 'suspended' }), s('bibhuti', { employmentStatus: 'terminated' }), s('sabina', { hireDate: '2026-12-16' }), s('dipak')],
  schoolId: 'sch',
  leaves,
  today: DATE,
})

describe('staff attendance register', () => {
  it('proposes on leave from approved leave, half day from a half-day leave, present otherwise; leaves out suspended, left and not yet started', () => {
    const lines = buildRegister(rows, leaves, undefined, DATE)
    expect(lines.map((x) => [x.row.id, x.status, x.saved])).toEqual([
      ['anita', 'on_leave', false],
      ['dipak', 'present', false],
      ['pooja', 'half_day', false],
      ['ram', 'present', false],
    ])
  })

  it('keeps what was saved over the proposal and counts it', () => {
    const day = { schoolId: 'sch', date: DATE, entries: [{ staffId: 'dipak', status: 'late' as const, checkIn: '10:20' }], markedBy: 'u', markedAt: 'x', version: 1 }
    const lines = buildRegister(rows, leaves, day, DATE)
    expect(lines.find((x) => x.row.id === 'dipak')).toMatchObject({ status: 'late', checkIn: '10:20', saved: true })
    expect(registerCounts(lines)).toEqual({ present: 1, late: 1, half_day: 1, absent: 0, on_leave: 1 })
  })

  it('sends a time only for present and late', () => {
    const lines = buildRegister(rows, leaves, undefined, DATE).map((x) => ({ ...x, checkIn: '09:55' }))
    expect(toEntries(lines)).toEqual([
      { staffId: 'anita', status: 'on_leave' },
      { staffId: 'dipak', status: 'present', checkIn: '09:55' },
      { staffId: 'pooja', status: 'half_day' },
      { staffId: 'ram', status: 'present', checkIn: '09:55' },
    ])
  })

  it('reads the day list’s status from what was saved, and only full-day leave before that', () => {
    const before = buildRegister(rows, leaves, undefined, DATE)
    expect(before.map((x) => [x.row.id, dayStatusOf(x)])).toEqual([
      ['anita', 'leave'],
      ['dipak', 'unmarked'],
      ['pooja', 'unmarked'],
      ['ram', 'unmarked'],
    ])
    expect(inToday(before, undefined)).toBeNull()
    const day = { schoolId: 'sch', date: DATE, entries: [{ staffId: 'dipak', status: 'late' as const }, { staffId: 'ram', status: 'absent' as const }, { staffId: 'pooja', status: 'half_day' as const }, { staffId: 'anita', status: 'on_leave' as const }], markedBy: 'u', markedAt: 'x', version: 1 }
    const after = buildRegister(rows, leaves, day, DATE)
    expect(after.map((x) => [x.row.id, dayStatusOf(x)])).toEqual([
      ['anita', 'leave'],
      ['dipak', 'in'],
      ['pooja', 'in'],
      ['ram', 'notIn'],
    ])
    expect(inToday(after, day)).toEqual({ in: 2, of: 4 })
  })

  it('counts only what was saved for the day line, never a proposal (S3-16)', () => {
    const before = buildRegister(rows, leaves, undefined, DATE)
    expect(Object.values(markedCounts(before)).every((v) => v === 0)).toBe(true)
    const day = { schoolId: 'sch', date: DATE, entries: [{ staffId: 'ram', status: 'late' as const }], markedBy: 'u', markedAt: 'x', version: 1 }
    const after = buildRegister(rows, leaves, day, DATE)
    expect(markedCounts(after)).toEqual({ present: 0, late: 1, half_day: 0, absent: 0, on_leave: 0 })
    // The others are on the register but not marked: they are not in.
    expect(inToday(after, day)).toEqual({ in: 1, of: after.length })
  })
})
