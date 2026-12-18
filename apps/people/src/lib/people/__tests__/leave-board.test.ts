import { describe, expect, it } from 'vitest'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { bulkApproveBlock, inLeavePreset, leaveGroupStarts, leavePresetCounts, leaveRows, leaveSummary, monthWeeks, orderLeaveRows, presetsFor, schoolMonthOf } from '..'

const TODAY = '2026-11-27' // a Friday
const SUN_FRI = [0, 1, 2, 3, 4, 5]
const l = (id: string, staffId: string, over: Partial<LeaveRequestResponseDto>) =>
  ({ leaveId: id, staffId, staffName: `${staffId} Rai`, leaveType: 'sick', startDate: TODAY, endDate: TODAY, durationType: 'full_day', totalDays: 1, status: 'approved', ...over }) as LeaveRequestResponseDto

const leaves = [
  l('a', 'anita', { startDate: '2026-11-26', endDate: '2026-11-27' }),
  l('b', 'bikash', { status: 'pending', leaveType: 'personal', startDate: '2026-11-26', endDate: '2026-11-26', createdAt: '2026-11-20T00:00:00Z' }),
  l('c', 'pooja', { status: 'pending', durationType: 'half_day_pm', startDate: '2026-11-30', endDate: '2026-11-30', createdAt: '2026-11-10T00:00:00Z' }),
  l('d', 'dipak', { status: 'rejected', startDate: '2026-11-10', endDate: '2026-11-10' }),
  l('e', 'hari', { leaveType: 'annual', startDate: '2026-11-02', endDate: '2026-11-06' }),
  l('f', 'ram', { status: 'pending', startDate: '2027-02-01', endDate: '2027-02-02', createdAt: '2026-11-25T00:00:00Z' }),
  l('g', 'old', { startDate: '2026-09-01', endDate: '2026-09-02' }),
  l('h', 'sita', { startDate: '2026-11-29', endDate: '2026-11-30' }),
  l('x', 'gone', { status: 'cancelled' }),
]
const month = schoolMonthOf(TODAY, 'ad')
const rows = leaveRows({ leaves, month, today: TODAY, schoolDays: SUN_FRI })
const byId = (id: string) => rows.find((r) => r.leave.leaveId === id)!
const ids = (list: readonly { leave: { leaveId: string } }[]) => list.map((r) => r.leave.leaveId)

describe('leave rows', () => {
  it('holds the month and every waiting request, never a cancelled one', () => {
    expect(ids(rows).sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'h'])
  })

  it('names who else is approved away on those days: the overlap count', () => {
    expect(byId('b').overlaps).toBe(1)
    expect(byId('b').others.map((o) => o.staffName)).toEqual(['anita Rai'])
    expect(byId('c').overlaps).toBe(1)
    expect(byId('f').overlaps).toBe(0)
  })
})

describe('presets by who is looking', () => {
  it('a decider has Waiting on you, Coming up, Earlier; a vice principal Coming up and Earlier', () => {
    expect(presetsFor(true)).toEqual(['wait', 'soon', 'past'])
    expect(presetsFor(false)).toEqual(['soon', 'past'])
  })

  it('the presets add up to All for either', () => {
    const decider = leavePresetCounts(rows, TODAY, true)
    expect(decider).toEqual({ '': 7, wait: 3, soon: 2, past: 2 })
    const viewer = leavePresetCounts(rows, TODAY, false)
    expect(viewer).toEqual({ '': 7, soon: 4, past: 3 })
  })

  it('a decider keeps a stale waiting request under Waiting, a vice principal reads it by date', () => {
    expect(inLeavePreset(byId('b'), 'past', TODAY, true)).toBe(false)
    expect(inLeavePreset(byId('b'), 'past', TODAY, false)).toBe(true)
  })
})

describe('order and groups', () => {
  it('waiting first by the oldest ask, then away now, this week, later, earlier', () => {
    const ordered = orderLeaveRows(rows, TODAY)
    expect(ids(ordered)).toEqual(['c', 'b', 'f', 'a', 'h', 'd', 'e'])
    expect(leaveGroupStarts(ordered, TODAY)).toEqual([
      { at: 0, group: 'wait' },
      { at: 3, group: 'now' },
      { at: 4, group: 'week' },
      { at: 5, group: 'past' },
    ])
  })
})

describe('bulk Approve', () => {
  it('only waiting requests with no one else away and no two on the same days', () => {
    expect(bulkApproveBlock([byId('f')])).toBeUndefined()
    expect(bulkApproveBlock([byId('f'), byId('a')])).toBe('notWaiting')
    expect(bulkApproveBlock([byId('b'), byId('f')])).toBe('othersAway')
    const one = leaveRows({ leaves: [l('p', 'p', { status: 'pending', startDate: '2026-12-01', endDate: '2026-12-02' }), l('q', 'q', { status: 'pending', startDate: '2026-12-02', endDate: '2026-12-02' })], month, today: TODAY, schoolDays: SUN_FRI })
    expect(bulkApproveBlock(one)).toBe('eachOther')
  })
})

describe('the month', () => {
  it('counts waiting, away today and people with leave this month', () => {
    expect(leaveSummary(rows, month)).toEqual({ waiting: 3, awayToday: 1, month: 5 })
  })

  it('lays the month out in weeks from Sunday with the closed days named', () => {
    const weeks = monthWeeks(month, SUN_FRI, TODAY, new Map([['2026-11-11', 'Tihar'], ['2026-11-12', undefined]]))
    expect(weeks[0]![0]!.day).toBe('2026-11-01')
    expect(weeks.every((w) => w.length === 7)).toBe(true)
    const day = (d: string) => weeks.flat().find((x) => x.day === d)!
    expect(day('2026-11-07').closed).toEqual({ name: undefined })
    expect(day('2026-11-11').closed).toEqual({ name: 'Tihar' })
    expect(day('2026-11-12').closed).toEqual({ name: undefined })
    expect(day('2026-11-10').closed).toBe(false)
    expect(day(TODAY).today).toBe(true)
    expect(weeks.flat().at(-1)!.inMonth).toBe(false)
  })
})
