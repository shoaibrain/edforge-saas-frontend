import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto, StaffResponseDto } from '@aibrains/shared-types'
import { awayPeople, awayToday, buildRegister, buildRoster, comingUp, needsYou, phoneNeeds } from '..'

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

  it('puts waiting requests first, then left-but-signs-in, and drops what is clear', () => {
    expect(needsYou(rows, leaves)).toEqual([
      { kind: 'requests', count: 1, names: ['dipak Rai'] },
      { kind: 'leftlogin', count: 1, names: ['bibhuti Rai'] },
      { kind: 'nologin', count: 1, names: ['prakash Rai'] },
    ])
  })

  it('counts and names everyone a need applies to, not only those it is the first flag of', () => {
    const team = buildRoster({
      staff: [s('a', { role: 'teacher', accessStatus: 'none' }), s('b', { role: 'teacher', accessStatus: 'invited', phone: undefined }), s('c', { role: 'teacher' })],
      schoolId: 'sch',
      today: TODAY,
    })
    expect(needsYou(team, [])).toEqual([
      { kind: 'noroom', count: 3, names: ['a Rai', 'b Rai', 'c Rai'] },
      { kind: 'invited', count: 1, names: ['b Rai'] },
      { kind: 'nologin', count: 1, names: ['a Rai'] },
      { kind: 'nophone', count: 1, names: ['b Rai'] },
    ])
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
})

describe('the phone overview (board E1)', () => {
  const team = buildRoster({
    staff: [s('s1', { role: 'teacher' }), s('s2', { role: 'teacher' }), s('s3'), s('s4')],
    schoolId: 'sch',
    leaves: [l('s1', { startDate: '2026-11-26', endDate: '2026-11-28' })],
    today: TODAY,
  })
  const day = (entries: Array<{ staffId: string; status: 'present' | 'absent' | 'on_leave' }>) => ({ schoolId: 'sch', date: TODAY, entries, markedBy: 'u', markedAt: 'x', version: 1 })

  it('puts the staff who can’t sign in first, then leave to answer, left-but-signs-in, roomless teachers and phones; drops what is zero or unknown', () => {
    const needs = [
      { kind: 'nophone' as const, count: 2, names: [] },
      { kind: 'requests' as const, count: 1, names: [] },
      { kind: 'noroom' as const, count: 3, names: [] },
      { kind: 'nologin' as const, count: 4, names: [] },
      { kind: 'leftlogin' as const, count: 1, names: [] },
    ]
    expect(phoneNeeds(needs, 6, true)).toEqual([
      { kind: 'signIn', count: 6 },
      { kind: 'requests', count: 1 },
      { kind: 'leftlogin', count: 1 },
      { kind: 'noroom', count: 3 },
      { kind: 'nophone', count: 2 },
    ])
    expect(phoneNeeds(needs, undefined, false).map((n) => n.kind)).toEqual(['requests', 'leftlogin', 'nophone'])
    expect(phoneNeeds([], 0, true)).toEqual([])
  })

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
