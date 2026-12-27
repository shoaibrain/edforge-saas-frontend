import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { leaveRows, ownLeave } from '..'

const TODAY = '2027-02-10' // a Wednesday
const MON_FRI = [1, 2, 3, 4, 5]
const l = (leaveId: string, startDate: string, endDate: string, over: Partial<LeaveRequestResponseDto> = {}) =>
  ({ leaveId, staffId: 's', staffName: 'S', leaveType: 'sick', startDate, endDate, durationType: 'full_day', status: 'approved', ...over }) as LeaveRequestResponseDto
const read = (leaves: LeaveRequestResponseDto[], closed: string[] = []) => {
  const closures = new Map(closed.map((d) => [d, undefined]))
  return ownLeave({ rows: leaveRows({ leaves, today: TODAY, schoolDays: MON_FRI, closures }), since: '2026-08-24', today: TODAY, schoolDays: MON_FRI, closures })
}
const ids = (rows: ReturnType<typeof read>['ahead']) => rows.map((r) => r.leave.leaveId)

describe('ownLeave', () => {
  it('counts school days only, half a day as half, and splits leave under way at today', () => {
    const own = read([l('now', '2027-02-09', '2027-02-16'), l('half', '2027-01-20', '2027-01-20', { durationType: 'half_day_am' }), l('ask', '2027-03-01', '2027-03-02', { status: 'pending' })], ['2027-02-15'])
    expect([own.taken, own.booked, own.asked]).toEqual([2.5, 3, 2])
    expect(own.days.map((d) => `${d.day} ${d.state}`)).toEqual([
      '2027-01-20 taken', '2027-02-09 taken', '2027-02-10 taken', '2027-02-11 booked', '2027-02-12 booked', '2027-02-16 booked', '2027-03-01 asked', '2027-03-02 asked',
    ])
    expect([ids(own.ahead), ids(own.past)]).toEqual([['now', 'ask'], ['half']])
  })

  it('leaves out last year, and what was turned down or cancelled', () => {
    const own = read([l('old', '2026-05-04', '2026-05-05'), l('no', '2027-02-01', '2027-02-01', { status: 'rejected' }), l('off', '2027-02-02', '2027-02-02', { status: 'cancelled' })])
    expect(own).toEqual({ taken: 0, booked: 0, asked: 0, days: [], ahead: [], past: [] })
  })

  it('draws a day once when two halves fall on it, and counts both', () => {
    const own = read([l('am', '2027-02-08', '2027-02-08', { durationType: 'half_day_am' }), l('pm', '2027-02-08', '2027-02-08', { durationType: 'half_day_pm' })])
    expect(own.days).toHaveLength(1)
    expect(own.taken).toBe(1)
  })

  it('a request never answered stays ahead, and the latest leave over comes first', () => {
    const own = read([l('late', '2027-02-01', '2027-02-01', { status: 'pending' }), l('a', '2026-10-05', '2026-10-05'), l('b', '2026-12-07', '2026-12-07')])
    expect([ids(own.ahead), ids(own.past)]).toEqual([['late'], ['b', 'a']])
  })
})
