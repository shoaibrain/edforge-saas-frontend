import { describe, expect, it } from 'vitest'
import { askProblem, calendarDays, closedOn, leaveSpan, pickDay } from '../leave-days'

// Sunday to Friday school, Saturday off: Nepal's usual week.
const WEEK = [0, 1, 2, 3, 4, 5]
// 2026-12-25 is a Friday (Christmas); 2026-12-26 a Saturday.
const CLOSED = new Map([['2026-12-25', { name: 'Christmas' }]])

describe('leave days', () => {
  it('counts both ends', () => {
    expect(calendarDays('2026-12-24', '2026-12-27')).toBe(4)
  })

  it('leaves the weekly day off and named closures out of the school days', () => {
    const span = leaveSpan('2026-12-24', '2026-12-27', WEEK, CLOSED)
    expect(span.schoolDays).toBe(2)
    expect(span.closed).toEqual([
      { day: '2026-12-25', name: 'Christmas' },
      { day: '2026-12-26', name: undefined },
    ])
  })

  it('reads a named closure before the weekly day off', () => {
    expect(closedOn('2026-12-25', WEEK, CLOSED)).toEqual({ name: 'Christmas' })
    expect(closedOn('2026-12-26', WEEK, CLOSED)).toEqual({})
    expect(closedOn('2026-12-24', WEEK, CLOSED)).toBeNull()
  })

  it('refuses more than 31 calendar days and names the last day that fits', () => {
    expect(askProblem('2026-12-24', '2027-01-24', '2026-12-16', WEEK, CLOSED)).toEqual({ key: 'tooLong', days: 32, lastDay: '2027-01-23' })
    expect(askProblem('2026-12-24', '2027-01-23', '2026-12-16', WEEK, CLOSED)).toBeNull()
  })

  it('keeps a guardian inside 30 days back and 180 ahead', () => {
    expect(askProblem('2026-11-15', '2026-11-16', '2026-12-16', WEEK, CLOSED)).toEqual({ key: 'tooEarly', firstDay: '2026-11-16' })
    expect(askProblem('2027-06-14', '2027-06-15', '2026-12-16', WEEK, CLOSED)?.key).toBe('tooLate')
  })

  it('has nothing to ask for when every day is closed', () => {
    expect(askProblem('2026-12-25', '2026-12-26', '2026-12-16', WEEK, CLOSED)).toEqual({ key: 'noSchoolDays' })
  })

  it('starts a range on the first press and ends it on the second', () => {
    const a = pickDay(null, '2026-12-24', 'from')
    expect(a).toEqual({ range: { from: '2026-12-24', to: '2026-12-24' }, next: 'to' })
    expect(pickDay(a.range, '2026-12-27', a.next)).toEqual({ range: { from: '2026-12-24', to: '2026-12-27' }, next: 'from' })
    expect(pickDay(a.range, '2026-12-20', 'to').range).toEqual({ from: '2026-12-20', to: '2026-12-20' })
  })
})
