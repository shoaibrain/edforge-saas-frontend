import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto, StaffResponseDto } from '@aibrains/shared-types'
import { awayPeople, awayToday, buildRegister, buildRoster, staffRoom } from '..'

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

  it('lists who is away today, soonest back first', () => {
    expect(awayToday(rows).map((r) => r.id)).toEqual(['anita', 'manisha'])
  })
})

describe('the overview (board E1, P5)', () => {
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

  it('seats the staff room by department, A to Z with those without one last, and marks who is away or not marked yet', () => {
    const rows = buildRoster({
      staff: [
        s('zara', { departmentName: 'Science' }),
        s('amit', { departmentName: 'Science' }),
        s('bina', { departmentName: 'Office ' }),
        s('chet'),
        s('susp', { departmentName: 'Office', employmentStatus: 'suspended' }),
        s('gone', { departmentName: 'Office', employmentStatus: 'terminated' }),
      ],
      schoolId: 'sch',
      leaves: [],
      today: TODAY,
    })
    const desks = staffRoom(rows, new Set(['amit']), new Set(['bina']))
    expect(desks.map((d) => [d.department, d.seats.map((x) => [x.row.id, x.mark])])).toEqual([
      ['Office', [['bina', 'unmarked']]],
      ['Science', [['amit', 'away'], ['zara', 'in']]],
      [null, [['chet', 'in']]],
    ])
  })
})
