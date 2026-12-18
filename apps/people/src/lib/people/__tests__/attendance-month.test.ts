/** Staff attendance for a month (P12): the strip per person, the counts, the presets and the closed days. */
import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto, StaffAttendanceDayDto } from '@aibrains/shared-types'
import { buildAttendanceMonth, inMonthPreset, monthPresetCounts, openDaysOf, worstFirst } from '../attendance-month'
import { schoolMonthOf } from '../month'
import type { PersonRow } from '../roster'

const month = schoolMonthOf('2026-11-15', 'ad')
const person = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id, onStaff: true, today: { kind: 'working' }, staff: {}, ...over }) as unknown as PersonRow

const day = (date: string, entries: StaffAttendanceDayDto['entries']): StaffAttendanceDayDto => ({ schoolId: 's', date, entries, markedBy: 'u', markedAt: `${date}T03:00:00Z`, version: 1 }) as StaffAttendanceDayDto
const leave = (over: Partial<LeaveRequestResponseDto>) => ({ leaveId: 'l', staffId: 'a', leaveType: 'sick', startDate: '2026-11-10', endDate: '2026-11-11', durationType: 'full_day', status: 'approved', ...over }) as LeaveRequestResponseDto

const open = openDaysOf(month, [0, 1, 2, 3, 4, 5], new Map([['2026-11-12', 'Holiday']]))
const build = (saved: StaffAttendanceDayDto[], leaves: LeaveRequestResponseDto[] = [], rows = [person('a'), person('b')]) => buildAttendanceMonth({ rows, month, open, saved, leaves })
const marks = (p: { days: Array<{ day: string; mark: string }> }, ...days: string[]) => days.map((d) => p.days.find((x) => x.day === d)!.mark)

describe('the month of school days', () => {
  it('closes the weekly day off and the calendar closures', () => {
    expect(open.has('2026-11-14')).toBe(false) // Saturday
    expect(open.has('2026-11-12')).toBe(false) // a holiday
    expect(open.has('2026-11-13')).toBe(true)
    expect(open.size).toBe(30 - 4 - 1)
  })
})

describe('a person’s strip', () => {
  const saved = [
    day('2026-11-02', [{ staffId: 'a', status: 'present' }, { staffId: 'b', status: 'late', checkIn: '09:20' }]),
    day('2026-11-03', [{ staffId: 'a', status: 'absent', note: 'Phoned in' }, { staffId: 'b', status: 'half_day', checkIn: '13:00' }]),
    day('2026-11-04', [{ staffId: 'a', status: 'on_leave' }]),
  ]
  const [a, b] = build(saved, [leave({ startDate: '2026-11-04', endDate: '2026-11-04' }), leave({ leaveId: 'l2', staffId: 'a', startDate: '2026-11-10', endDate: '2026-11-11', leaveType: 'personal' })])

  it('marks in, late, absent and leave from the saved days, with the time and the note', () => {
    expect(marks(a, '2026-11-02', '2026-11-03', '2026-11-04')).toEqual(['in', 'absent', 'leave'])
    expect(a.days.find((d) => d.day === '2026-11-03')?.note).toBe('Phoned in')
    expect(b.days.find((d) => d.day === '2026-11-02')).toMatchObject({ mark: 'late', at: '09:20' })
    expect(b.days.find((d) => d.day === '2026-11-03')).toMatchObject({ mark: 'in', half: true })
  })

  it('names the type of a leave day from the approved leave', () => {
    expect(a.days.find((d) => d.day === '2026-11-04')?.leaveType).toBe('sick')
  })

  it('shows approved leave on a day nobody saved, and never assumes the rest are in', () => {
    expect(marks(a, '2026-11-10', '2026-11-11', '2026-11-16')).toEqual(['leave', 'leave', 'unmarked'])
    expect(a.days.find((d) => d.day === '2026-11-10')?.leaveType).toBe('personal')
  })

  it('draws the Saturday and the holiday as closed even when something was saved', () => {
    const [c] = build([day('2026-11-14', [{ staffId: 'a', status: 'present' }])], [], [person('a')])
    expect(marks(c, '2026-11-14', '2026-11-12')).toEqual(['closed', 'closed'])
  })

  it('counts days in (late included), late, absent and leave', () => {
    expect(a).toMatchObject({ inDays: 1, lateDays: 0, absentDays: 1, leaveDays: 3 })
    expect(b).toMatchObject({ inDays: 2, lateDays: 1, absentDays: 0, leaveDays: 0 })
  })

  it('leaves out waiting leave, and people not on staff or suspended', () => {
    const rows = [person('a'), person('gone', { onStaff: false }), person('off', { today: { kind: 'suspended' } })]
    const out = build([], [leave({ status: 'pending' })], rows)
    expect(out.map((p) => p.row.id)).toEqual(['a'])
    expect(out[0].leaveDays).toBe(0)
  })
})

describe('presets and order', () => {
  const late3 = ['02', '03', '04'].map((d) => day(`2026-11-${d}`, [{ staffId: 'a', status: 'late' }, { staffId: 'b', status: d === '02' ? 'absent' : 'present' }, { staffId: 'c', status: 'late' }]))
  const people = build(late3, [], [person('a'), person('b'), person('c')])

  it('Late 3 or more and Absent count from the month, status only', () => {
    expect(monthPresetCounts(people)).toEqual({ '': 3, late: 2, absent: 1 })
    expect(people.filter((p) => inMonthPreset(p, 'late')).map((p) => p.row.id)).toEqual(['a', 'c'])
  })

  it('puts the most absent first, then the most late, then by name', () => {
    expect([...people].sort(worstFirst).map((p) => p.row.id)).toEqual(['b', 'a', 'c'])
  })
})
