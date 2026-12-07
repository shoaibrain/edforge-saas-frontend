/**
 * The Leave board, as data: one row per request in the month (or waiting for
 * an answer), the chip counts, the day strip and the band. A request waiting
 * for an answer is never counted as away; it shows hatched on the strip.
 */
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { addDays, covers, isHalfDay, isTaken, isWaiting, leaveSeries, weekdayOf, workingDaysOff, type LeaveSeries } from './leave'
import { dayNumber, type SchoolMonth } from './month'

export type LeaveState = 'wait' | 'away' | 'ok' | 'taken' | 'no' | 'cancelled'
export const BOARD_CHIPS = ['wait', 'away', 'ok', 'no', 'all'] as const
export type BoardChip = (typeof BOARD_CHIPS)[number] | 'back'
export const LEAVE_SORTS = ['soon', 'asked', 'name'] as const
export type LeaveSort = (typeof LEAVE_SORTS)[number]

export interface LeaveRow {
  leave: LeaveRequestResponseDto
  state: LeaveState
  /** Working days it takes (half a day = 0.5). */
  days: number
  /** Other people already away on at least one of its days: a waiting request with any says Review. */
  overlaps: number
}

export interface StripDay {
  day: string
  num: number
  weekday: number
  off: boolean
  today: boolean
  /** Approved leave covering the day. */
  away: number
  waiting: number
  marks: Array<{ series: LeaveSeries; waiting: boolean; half: boolean; leaveId: string }>
}

export function leaveState(l: LeaveRequestResponseDto, today: string): LeaveState {
  if (isWaiting(l.status)) return 'wait'
  if (l.status === 'rejected') return 'no'
  if (l.status === 'cancelled') return 'cancelled'
  if (isTaken(l.status)) {
    if (covers(l, today)) return 'away'
    return l.endDate.slice(0, 10) < today ? 'taken' : 'ok'
  }
  return 'ok'
}

function inChip(r: LeaveRow, chip: BoardChip, today = ''): boolean {
  switch (chip) {
    case 'back': {
      const back = r.leave.endDate.slice(0, 10)
      return (r.state === 'away' || r.state === 'ok') && back >= today && back < addDays(today, 7)
    }
    case 'wait':
      return r.state === 'wait'
    case 'away':
      return r.state === 'away'
    case 'ok':
      return r.state === 'ok' || r.state === 'away' || r.state === 'taken'
    case 'no':
      return r.state === 'no'
    case 'all':
      return r.state !== 'cancelled'
  }
}

export interface LeaveBoard {
  rows: LeaveRow[]
  chips: Record<(typeof BOARD_CHIPS)[number], number>
  strip: StripDay[]
  awayToday: number
  waiting: number
  /** Working days off in the month by leave type (approved only). */
  monthByType: Array<{ type: string; days: number }>
  monthDays: number
  /** People with approved leave in the month. */
  monthPeople: number
  /** The person who takes most of the month's days, when it is more than half. */
  mostly?: { staffId: string; name: string; type: string }
  /** People away today, by staff ID. */
  awayIds: string[]
  /** Approved leave that ends within the week: back next week. */
  backSoon: number
  /** Requests in the month (or waiting), cancelled left out. */
  total: number
}

export function buildLeaveBoard(input: {
  leaves: readonly LeaveRequestResponseDto[]
  month: SchoolMonth
  today: string
  schoolDays: readonly number[]
  chip?: BoardChip
  day?: string
  q?: string
  type?: string
  /** Only people with this job; `jobOf` reads it from the roster. */
  job?: string
  jobOf?: (staffId: string) => string | undefined
  sort?: LeaveSort
}): LeaveBoard {
  const { month, today, schoolDays } = input
  const open = new Set(schoolDays)
  const inMonth = (l: LeaveRequestResponseDto) => l.startDate.slice(0, 10) <= month.to && l.endDate.slice(0, 10) >= month.from
  const relevant = input.leaves.filter((l) => inMonth(l) || isWaiting(l.status))
  const approved = relevant.filter((l) => isTaken(l.status))

  const all: LeaveRow[] = relevant.map((l) => {
    const others = approved.filter((o) => o.leaveId !== l.leaveId && o.staffId !== l.staffId && o.startDate <= l.endDate && o.endDate >= l.startDate)
    return { leave: l, state: leaveState(l, today), days: workingDaysOff(l, schoolDays), overlaps: new Set(others.map((o) => o.staffId)).size }
  })

  const chips = Object.fromEntries(BOARD_CHIPS.map((c) => [c, all.filter((r) => inChip(r, c, today)).length])) as Record<(typeof BOARD_CHIPS)[number], number>
  const text = input.q?.trim().toLowerCase()
  const byName = (a: LeaveRow, b: LeaveRow) => a.leave.staffName.localeCompare(b.leave.staffName)
  const sorters: Record<LeaveSort, (a: LeaveRow, b: LeaveRow) => number> = {
    // Waiting first (S8-08), then the soonest.
    soon: (a, b) => Number(b.state === 'wait') - Number(a.state === 'wait') || a.leave.startDate.localeCompare(b.leave.startDate) || byName(a, b),
    asked: (a, b) => (a.leave.createdAt ?? '').localeCompare(b.leave.createdAt ?? '') || byName(a, b),
    name: (a, b) => byName(a, b) || a.leave.startDate.localeCompare(b.leave.startDate),
  }
  const rows = all
    .filter((r) => (text ? `${r.leave.staffName} ${r.leave.reason ?? ''}`.toLowerCase().includes(text) : inChip(r, input.chip ?? 'wait', today)))
    .filter((r) => !input.day || covers(r.leave, input.day))
    .filter((r) => !input.type || r.leave.leaveType === input.type)
    .filter((r) => !input.job || input.jobOf?.(r.leave.staffId) === input.job)
    .sort(sorters[input.sort ?? 'soon'])

  const strip: StripDay[] = month.days.map((day) => {
    const on = relevant.filter((l) => (isTaken(l.status) || isWaiting(l.status)) && covers(l, day))
    const off = !open.has(weekdayOf(day))
    return {
      day,
      num: dayNumber(day, month.kind),
      weekday: weekdayOf(day),
      off,
      today: day === today,
      away: off ? 0 : on.filter((l) => isTaken(l.status)).length,
      waiting: off ? 0 : on.filter((l) => isWaiting(l.status)).length,
      marks: off ? [] : on.map((l) => ({ series: leaveSeries(l.leaveType), waiting: isWaiting(l.status), half: isHalfDay(l.durationType), leaveId: l.leaveId })),
    }
  })

  const byType = new Map<string, number>()
  for (const l of approved) byType.set(l.leaveType, (byType.get(l.leaveType) ?? 0) + workingDaysOff(l, schoolDays, month.from, month.to))
  const monthByType = [...byType].map(([type, days]) => ({ type, days })).filter((x) => x.days > 0).sort((a, b) => b.days - a.days)

  const byPerson = new Map<string, { name: string; days: number; type: string }>()
  for (const l of approved) {
    const d = workingDaysOff(l, schoolDays, month.from, month.to)
    if (d <= 0) continue
    const p = byPerson.get(l.staffId) ?? { name: l.staffName, days: 0, type: l.leaveType }
    p.days += d
    byPerson.set(l.staffId, p)
  }
  const monthTotal = monthByType.reduce((n, x) => n + x.days, 0)
  const top = [...byPerson].sort((a, b) => b[1].days - a[1].days)[0]
  const awayIds = [...new Set(approved.filter((l) => covers(l, today)).map((l) => l.staffId))]

  return {
    rows,
    chips,
    strip,
    monthPeople: byPerson.size,
    mostly: top && top[1].days * 2 > monthTotal ? { staffId: top[0], name: top[1].name, type: top[1].type } : undefined,
    awayIds,
    backSoon: all.filter((r) => inChip(r, 'back', today)).length,
    total: chips.all,
    awayToday: awayIds.length,
    waiting: chips.wait,
    monthByType,
    monthDays: monthByType.reduce((n, x) => n + x.days, 0),
  }
}
