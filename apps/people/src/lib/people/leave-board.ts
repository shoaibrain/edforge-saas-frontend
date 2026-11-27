/**
 * The Leave board, as data: one row per request in the month (or waiting for
 * an answer), the chip counts, the day strip and the band. A request waiting
 * for an answer is never counted as away; it shows hatched on the strip.
 */
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { covers, isHalfDay, isTaken, isWaiting, leaveHue, weekdayOf, workingDaysOff, type LeaveHue } from './leave'
import { dayNumber, type SchoolMonth } from './month'

export type LeaveState = 'wait' | 'away' | 'ok' | 'taken' | 'no' | 'cancelled'
export const BOARD_CHIPS = ['wait', 'away', 'ok', 'no', 'all'] as const
export type BoardChip = (typeof BOARD_CHIPS)[number]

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
  marks: Array<{ hue: LeaveHue; waiting: boolean; half: boolean; leaveId: string }>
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

function inChip(r: LeaveRow, chip: BoardChip): boolean {
  switch (chip) {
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
  chips: Record<BoardChip, number>
  strip: StripDay[]
  awayToday: number
  waiting: number
  /** Working days off in the month by leave type (approved only). */
  monthByType: Array<{ type: string; days: number }>
  monthDays: number
}

export function buildLeaveBoard(input: {
  leaves: readonly LeaveRequestResponseDto[]
  month: SchoolMonth
  today: string
  schoolDays: readonly number[]
  chip?: BoardChip
  day?: string
  q?: string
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

  const chips = Object.fromEntries(BOARD_CHIPS.map((c) => [c, all.filter((r) => inChip(r, c)).length])) as Record<BoardChip, number>
  const text = input.q?.trim().toLowerCase()
  const rows = all
    .filter((r) => (text ? r.leave.staffName.toLowerCase().includes(text) : inChip(r, input.chip ?? 'wait')))
    .filter((r) => !input.day || covers(r.leave, input.day))
    .sort((a, b) => a.leave.startDate.localeCompare(b.leave.startDate) || a.leave.staffName.localeCompare(b.leave.staffName))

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
      marks: off ? [] : on.map((l) => ({ hue: leaveHue(l.leaveType), waiting: isWaiting(l.status), half: isHalfDay(l.durationType), leaveId: l.leaveId })),
    }
  })

  const byType = new Map<string, number>()
  for (const l of approved) byType.set(l.leaveType, (byType.get(l.leaveType) ?? 0) + workingDaysOff(l, schoolDays, month.from, month.to))
  const monthByType = [...byType].map(([type, days]) => ({ type, days })).filter((x) => x.days > 0).sort((a, b) => b.days - a.days)

  return {
    rows,
    chips,
    strip,
    awayToday: approved.filter((l) => covers(l, today)).length,
    waiting: chips.wait,
    monthByType,
    monthDays: monthByType.reduce((n, x) => n + x.days, 0),
  }
}
