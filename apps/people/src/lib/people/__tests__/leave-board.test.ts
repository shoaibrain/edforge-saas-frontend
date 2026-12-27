import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { awayRows, covers, leaveDayCounts, dayOrder, leaveGroups, leaveRows, leaveSummary, monthWeeks, schoolMonthOf, waitingRows } from '..'

const TODAY = '2026-11-25' // a Wednesday
const SUN_FRI = [0, 1, 2, 3, 4, 5]
const l = (id: string, staffId: string, over: Partial<LeaveRequestResponseDto>) =>
  ({ leaveId: id, staffId, staffName: `${staffId} Rai`, leaveType: 'sick', startDate: TODAY, endDate: TODAY, durationType: 'full_day', totalDays: 1, status: 'approved', ...over }) as LeaveRequestResponseDto

const leaves = [
  l('a', 'anita', { startDate: '2026-11-24', endDate: '2026-11-25' }),
  l('b', 'bikash', { status: 'pending', startDate: '2026-11-27', endDate: '2026-12-01', createdAt: '2026-11-20T00:00:00Z' }),
  l('c', 'pooja', { status: 'pending', durationType: 'half_day_pm', startDate: '2026-11-30', endDate: '2026-11-30', createdAt: '2026-11-10T00:00:00Z' }),
  l('d', 'dipak', { status: 'rejected', startDate: '2026-11-10', endDate: '2026-11-10' }),
  l('e', 'hari', { startDate: '2026-11-02', endDate: '2026-11-06', status: 'completed' }),
  l('f', 'ram', { status: 'pending', startDate: '2027-01-11', endDate: '2027-01-12', createdAt: '2026-11-24T00:00:00Z' }),
  l('g', 'gita', { startDate: '2026-12-02', endDate: '2026-12-02' }),
  l('h', 'anita', { startDate: '2026-11-29', endDate: '2026-11-30' }),
  l('x', 'gone', { status: 'cancelled' }),
]
const month = schoolMonthOf(TODAY, 'ad')
const rows = leaveRows({ leaves, today: TODAY, schoolDays: SUN_FRI, closures: new Map([['2026-11-30', 'Udhauli']]) })
const ids = (list: readonly { leave: { leaveId: string } }[]) => list.map((r) => r.leave.leaveId)
const days = (id: string) => rows.find((r) => r.leave.leaveId === id)!.days

describe('the Leave place’s rows', () => {
  it('holds what is asked and what is approved, never a turned down or cancelled request', () => {
    expect(ids(rows).sort()).toEqual(['a', 'b', 'c', 'e', 'f', 'g', 'h'])
  })

  it('counts school days: not the weekly day off, not a holiday, half for half a day', () => {
    expect(days('b')).toBe(3) // Fri 27, Sun 29, Tue 1: Saturday and the 30th are closed
    expect(days('c')).toBe(0) // asked for on a holiday
    expect(leaveRows({ leaves: [leaves[2]!], today: TODAY, schoolDays: SUN_FRI, closures: new Map() })[0]!.days).toBe(0.5)
  })

  it('reads the oldest ask first, and never counts a request as away', () => {
    expect(ids(waitingRows(rows))).toEqual(['c', 'b', 'f'])
    expect(ids(awayRows(rows))).toEqual(['a'])
  })

  it('a day names who is away now, then who is asking, then the rest by name', () => {
    expect(ids(dayOrder(rows))).toEqual(['a', 'c', 'b', 'f', 'h', 'g', 'e'])
  })

  it('sums requests waiting, people away today and people with leave this month', () => {
    expect(leaveSummary(rows, month)).toEqual({ waiting: 3, awayToday: 1, month: 4 })
  })
})

describe('a month as a list', () => {
  it('reads this week, next week into the next month, then what is over', () => {
    expect(leaveGroups(rows, month, TODAY, SUN_FRI).map((g) => [g.group, ids(g.rows)])).toEqual([
      ['week', ['a', 'b']],
      ['next', ['h', 'c', 'g']],
      ['earlier', ['e']],
    ])
  })

  it('leaves the rest of the month under later', () => {
    const first = '2026-11-01'
    const early = leaveRows({ leaves, today: first, schoolDays: SUN_FRI, closures: new Map() })
    expect(leaveGroups(early, month, first, SUN_FRI).map((g) => [g.group, ids(g.rows)])).toEqual([
      ['week', ['e']],
      ['later', ['a', 'b', 'h', 'c']],
    ])
  })

  it('another month reads week by week, each named for its first school day', () => {
    const monFri = [1, 2, 3, 4, 5]
    const december = schoolMonthOf('2026-12-01', 'ad')
    // b began in November: it stands in the month's first week.
    expect(leaveGroups(rows, december, TODAY, SUN_FRI).map((g) => [g.group, g.from, ids(g.rows)])).toEqual([['weekOf', '2026-11-29', ['b', 'g']]])
    expect(leaveGroups(rows, schoolMonthOf('2027-01-01', 'ad'), TODAY, monFri).map((g) => [g.group, g.from, ids(g.rows)])).toEqual([['weekOf', '2027-01-11', ['f']]])
    expect(leaveGroups(rows, schoolMonthOf('2027-03-01', 'ad'), TODAY, SUN_FRI)).toEqual([])
  })
})

describe('a month as weeks', () => {
  it('starts on Sunday with the closed days named', () => {
    const weeks = monthWeeks(month, SUN_FRI, TODAY, new Map([['2026-11-11', 'Tihar'], ['2026-11-12', undefined]]))
    expect(weeks[0]![0]!.day).toBe('2026-11-01')
    expect(weeks.every((w) => w.length === 7)).toBe(true)
    const day = (d: string) => weeks.flat().find((x) => x.day === d)!
    expect(day('2026-11-07').closed).toEqual({ name: undefined })
    expect(day('2026-11-11').closed).toEqual({ name: 'Tihar' })
    expect(day('2026-11-12').closed).toEqual({ name: undefined })
    expect(day('2026-11-10').closed).toBe(false)
    expect(day('2026-12-05')).toMatchObject({ inMonth: false, closed: false })
  })
})

describe('a busy week reads the same as a list and as a month', () => {
  const half = (id: string, staffId: string, day: string, part: 'am' | 'pm', status: 'approved' | 'pending') =>
    l(id, staffId, { startDate: day, endDate: day, durationType: `half_day_${part}`, status })
  const span = (id: string, staffId: string, startDate: string, endDate: string, status: 'approved' | 'pending' = 'approved') =>
    l(id, staffId, { startDate, endDate, status })
  // Sun 22 to Sat 28 November, with Thursday a holiday.
  const closures = new Map([['2026-11-26', 'Holiday']])
  const busy = leaveRows({
    today: TODAY,
    schoolDays: SUN_FRI,
    closures,
    leaves: [
      span('1', 'anita', '2026-11-22', '2026-11-23'),
      span('2', 'bikash', '2026-11-23', '2026-11-25'),
      half('3', 'pooja', TODAY, 'am', 'approved'),
      half('4', 'pooja', TODAY, 'pm', 'approved'),
      span('5', 'dipak', '2026-11-24', '2026-11-27'),
      span('6', 'hari', TODAY, TODAY),
      half('7', 'ram', '2026-11-27', 'am', 'approved'),
      half('8', 'ram', '2026-11-27', 'pm', 'pending'),
      span('9', 'gita', '2026-11-22', '2026-11-22', 'pending'),
      span('10', 'maya', '2026-11-23', '2026-11-24', 'pending'),
      span('11', 'nabin', TODAY, '2026-11-27', 'pending'),
      half('12', 'sita', '2026-11-27', 'am', 'pending'),
      half('13', 'sita', '2026-11-27', 'pm', 'pending'),
      span('14', 'kiran', '2026-11-28', '2026-11-28', 'pending'),
    ],
  })
  const schoolDaysOfMonth = monthWeeks(month, SUN_FRI, TODAY, closures).flat().filter((d) => d.inMonth && !d.closed).map((d) => d.day)
  const listed = (today: string, day: string) => {
    const on = leaveGroups(busy, month, today, SUN_FRI).flatMap((g) => g.rows).filter((r) => covers(r.leave, day))
    const count = (asking: boolean) => new Set(on.filter((r) => (r.state === 'wait') === asking).map((r) => r.leave.staffId)).size
    return { away: count(false), asking: count(true) }
  }

  it('counts on every school day the people the list names, read from today or from another month', () => {
    for (const today of [TODAY, '2026-12-10']) {
      for (const day of schoolDaysOfMonth) expect([day, leaveDayCounts(busy, day)]).toEqual([day, listed(today, day)])
    }
  })

  it('counts a person once, however many requests they have that day', () => {
    expect(leaveDayCounts(busy, TODAY)).toEqual({ away: 4, asking: 1 })
    expect(leaveDayCounts(busy, '2026-11-27')).toEqual({ away: 2, asking: 3 })
    expect(leaveSummary(busy, month).awayToday).toBe(listed(TODAY, TODAY).away)
  })
})
