import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto, StaffResponseDto } from '@aibrains/shared-types'
import { awayPeople, awayToday, buildRegister, buildRoster, comingUp, weekLeave } from '..'

const TODAY = '2026-11-27'
const s = (id: string, over: Partial<StaffResponseDto> = {}) =>
  ({ staffId: id, staffUniqueId: id, firstName: id, lastSurname: 'Rai', email: `${id}@x.np`, phone: '9851000000', birthDate: '1990-01-01', role: 'admin_staff', employmentType: 'full_time', employmentStatus: 'active', hireDate: '2020-01-01', primarySchoolId: 'sch', accessStatus: 'active', ...over }) as StaffResponseDto
const l = (staffId: string, over: Partial<LeaveRequestResponseDto>) =>
  ({ leaveId: `${staffId}-${over.startDate}`, staffId, staffName: `${staffId} Rai`, leaveType: 'sick', startDate: TODAY, endDate: TODAY, durationType: 'full_day', totalDays: 1, status: 'approved', ...over }) as LeaveRequestResponseDto

describe('overview lists', () => {
  const leaves = [
    l('anita', { startDate: '2026-11-26', endDate: '2026-11-28' }),
    l('dipak', { status: 'pending', startDate: '2026-12-09', endDate: '2026-12-10' }),
    l('ram', { startDate: '2026-12-04', endDate: '2026-12-05', leaveType: 'personal' }),
    l('manisha', { startDate: '2026-09-01', endDate: '2027-02-01', leaveType: 'maternity' }),
  ]
  const rows = buildRoster({
    staff: [s('anita'), s('dipak'), s('ram'), s('manisha'), s('prakash', { accessStatus: 'none' }), s('bibhuti', { employmentStatus: 'terminated', accessStatus: 'active' }), s('sabina', { hireDate: '2026-12-16' })],
    schoolId: 'sch',
    leaves,
    today: TODAY,
  })

  it('lists leave that starts, people who come back, and new starters, by date', () => {
    expect(comingUp(rows, leaves, TODAY, '2026-12-27').map((c) => [c.kind, c.date, c.staffId])).toEqual([
      ['returns', '2026-11-29', 'anita'],
      ['leaveStarts', '2026-12-04', 'ram'],
      ['starts', '2026-12-16', 'sabina'],
    ])
  })

  it('lists who is away today, soonest back first', () => {
    expect(awayToday(rows).map((r) => r.id)).toEqual(['anita', 'manisha'])
  })

  it('gives the week of leave by day: who is away today, then leave that starts and who comes back (S10-03)', () => {
    expect(weekLeave(rows, leaves, TODAY).map((d) => [d.date, d.items.map((i) => [i.kind, i.staffId])])).toEqual([
      [TODAY, [['away', 'anita'], ['away', 'manisha']]],
      ['2026-11-29', [['returns', 'anita']]],
    ])
    expect(weekLeave(rows, leaves, TODAY, 14).map((d) => d.date)).toEqual([TODAY, '2026-11-29', '2026-12-04'])
    expect(weekLeave(rows, leaves, TODAY, 14, 2)).toHaveLength(2)
    expect(weekLeave([], [], TODAY)).toEqual([])
  })
})

describe('the phone overview (board E1)', () => {
  const team = buildRoster({
    staff: [s('s1', { role: 'teacher' }), s('s2', { role: 'teacher' }), s('s3'), s('s4')],
    schoolId: 'sch',
    leaves: [l('s1', { startDate: '2026-11-26', endDate: '2026-11-28' })],
    today: TODAY,
  })
  const day = (entries: Array<{ staffId: string; status: 'present' | 'absent' | 'on_leave' }>) => ({ schoolId: 'sch', date: TODAY, entries, markedBy: 'u', markedAt: 'x', version: 1 })

  it('is away: approved leave from the roster, and, once the day is saved, marked on leave or not in', () => {
    expect(awayPeople(team, null).map((a) => [a.row.id, a.notIn, !!a.leave])).toEqual([['s1', false, true]])
    const lines = buildRegister(team, [l('s1', { startDate: '2026-11-26', endDate: '2026-11-28' })], day([{ staffId: 's2', status: 'absent' }, { staffId: 's3', status: 'on_leave' }, { staffId: 's4', status: 'present' }]), TODAY)
    expect(awayPeople(team, lines).map((a) => [a.row.id, a.notIn, !!a.leave])).toEqual([
      ['s1', false, true],
      ['s3', false, false],
      ['s2', true, false],
    ])
  })
})
