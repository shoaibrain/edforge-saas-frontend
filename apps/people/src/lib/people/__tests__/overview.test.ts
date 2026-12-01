import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto, StaffResponseDto } from '@aibrains/shared-types'
import { awayToday, buildRoster, comingUp, needsYou, periodLoad } from '..'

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

describe('periodLoad', () => {
  const t = (id: string) => s(id, { role: 'teacher' })
  const room = (id: string, periods: number) => ({ sectionId: `s-${id}`, primaryTeacherId: id, meetings: Array.from({ length: periods }, () => ({})) }) as never

  it('is null with no teachers on staff', () => {
    expect(periodLoad(buildRoster({ staff: [s('x')], schoolId: 'sch', today: TODAY }))).toBeNull()
  })

  it('holds the bands back until at least half the teachers have a timetable', () => {
    const rows = buildRoster({ staff: [t('a'), t('b'), t('c')], schoolId: 'sch', sections: [room('a', 22)], today: TODAY })
    expect(periodLoad(rows)).toEqual({ teachers: 3, timetabled: 1, bands: null })
    const most = buildRoster({ staff: [t('a'), t('b'), t('c')], schoolId: 'sch', sections: [room('a', 22), room('b', 12)], today: TODAY })
    expect(periodLoad(most)).toEqual({ teachers: 3, timetabled: 2, bands: { high: 1, mid: 1, low: 0 } })
  })
})
