import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { buildLeaveBoard, schoolMonthOf } from '..'

const TODAY = '2026-11-27' // a Friday
const SUN_FRI = [0, 1, 2, 3, 4, 5]
const l = (id: string, staffId: string, over: Partial<LeaveRequestResponseDto>) =>
  ({ leaveId: id, staffId, staffName: `${staffId} Rai`, leaveType: 'sick', startDate: TODAY, endDate: TODAY, durationType: 'full_day', totalDays: 1, status: 'approved', ...over }) as LeaveRequestResponseDto

const leaves = [
  l('a', 'anita', { startDate: '2026-11-26', endDate: '2026-11-27' }),
  l('b', 'bikash', { status: 'pending', leaveType: 'personal', startDate: '2026-11-26', endDate: '2026-11-26' }),
  l('c', 'pooja', { status: 'pending', durationType: 'half_day_pm' }),
  l('d', 'dipak', { status: 'rejected', startDate: '2026-11-10', endDate: '2026-11-10' }),
  l('e', 'hari', { leaveType: 'annual', startDate: '2026-11-02', endDate: '2026-11-06' }),
  l('f', 'ram', { status: 'pending', startDate: '2027-02-01', endDate: '2027-02-02' }),
  l('g', 'old', { startDate: '2026-09-01', endDate: '2026-09-02' }),
]
const month = schoolMonthOf(TODAY, 'ad')

describe('leave board', () => {
  const board = buildLeaveBoard({ leaves, month, today: TODAY, schoolDays: SUN_FRI })

  it('lists waiting requests first by default, including ones outside the month', () => {
    expect(board.rows.map((r) => r.leave.leaveId)).toEqual(['b', 'c', 'f'])
    expect(board.chips).toEqual({ wait: 3, away: 1, ok: 2, no: 1, all: 6 })
  })

  it('flags a waiting request that falls on a day someone is already away', () => {
    expect(board.rows.find((r) => r.leave.leaveId === 'b')?.overlaps).toBe(1)
    expect(board.rows.find((r) => r.leave.leaveId === 'f')?.overlaps).toBe(0)
  })

  it('counts approved leave only as away, hatches waiting, skips days off', () => {
    const fri = board.strip.find((d) => d.day === TODAY)!
    expect([fri.away, fri.waiting, fri.today]).toEqual([1, 1, true])
    expect(fri.marks.find((m) => m.leaveId === 'c')).toEqual({ series: 'sick', waiting: true, half: true, leaveId: 'c' })
    const sat = board.strip.find((d) => d.day === '2026-11-28')!
    expect([sat.off, sat.away, sat.marks.length]).toEqual([true, 0, 0])
    expect(board.awayToday).toBe(1)
  })

  it('totals working days off in the month by type', () => {
    expect(board.monthByType).toEqual([{ type: 'annual', days: 5 }, { type: 'sick', days: 2 }])
    expect(board.monthDays).toBe(7)
  })

  it('filters by chip, day and name', () => {
    expect(buildLeaveBoard({ leaves, month, today: TODAY, schoolDays: SUN_FRI, chip: 'ok' }).rows.map((r) => r.leave.leaveId)).toEqual(['e', 'a'])
    expect(buildLeaveBoard({ leaves, month, today: TODAY, schoolDays: SUN_FRI, chip: 'all', day: '2026-11-26' }).rows.map((r) => r.leave.leaveId)).toEqual(['b', 'a'])
    expect(buildLeaveBoard({ leaves, month, today: TODAY, schoolDays: SUN_FRI, q: 'hari' }).rows.map((r) => r.leave.leaveId)).toEqual(['e'])
  })

  it('puts waiting first under All, then the soonest (S8-08)', () => {
    expect(buildLeaveBoard({ leaves, month, today: TODAY, schoolDays: SUN_FRI, chip: 'all' }).rows.map((r) => r.leave.leaveId)).toEqual(['b', 'c', 'f', 'e', 'd', 'a'])
    // An asked-for order is the reader's own.
    expect(buildLeaveBoard({ leaves, month, today: TODAY, schoolDays: SUN_FRI, chip: 'all', sort: 'name' }).rows[0].leave.leaveId).toBe('a')
  })
})
