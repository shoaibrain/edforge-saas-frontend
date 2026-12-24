/**
 * Where each person stands today on the Staff list (design 2.0.1, people-staff-staff):
 * in, away or not marked yet. One definition feeds the presets, the All count and the
 * leaders' Today card, so they always add up: All = In today + Away + Not marked.
 */
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { addIsoDays } from '@edforge/date-utils'
import type { DayWord } from './staff-directory'
import type { RegisterLine } from './attendance'
import type { PersonRow } from './roster'

export type DayPlace = 'in' | 'away' | 'unmarked'

/**
 * `word` is the day's word from the staff attendance (dayWordOf). Without staff
 * attendance (`plain`) nobody is "not marked": a person is in unless leave or a
 * suspension keeps them away.
 */
export function dayPlaceOf(row: PersonRow, word: DayWord, line?: RegisterLine): DayPlace {
  switch (word.kind) {
    case 'in':
    case 'late':
      return 'in'
    case 'half':
      return line?.leave ? 'away' : 'in'
    case 'absent':
    case 'leave':
      return 'away'
    case 'unmarked':
      return 'unmarked'
    case 'plain':
      return row.today.kind === 'working' ? 'in' : 'away'
  }
}

export interface DayCounts {
  all: number
  in: number
  away: number
  unmarked: number
}

export function dayCounts(rows: readonly PersonRow[], placeOf: (row: PersonRow) => DayPlace): DayCounts {
  const out: DayCounts = { all: rows.length, in: 0, away: 0, unmarked: 0 }
  for (const r of rows) out[placeOf(r)] += 1
  return out
}

/** The leave that keeps a person away today, from the register or the roster. */
export function leaveToday(row: PersonRow, line?: RegisterLine): LeaveRequestResponseDto | undefined {
  if (line?.leave) return line.leave
  return row.today.kind === 'leave' || row.today.kind === 'long' ? row.today.leave : undefined
}

/** What kind of absence it is, never the reason the person wrote (D-19). */
export type AwayKind = { kind: 'leave'; type: string } | { kind: 'morning' } | { kind: 'afternoon' } | { kind: 'absent' } | { kind: 'away' }

export function awayKindOf(leave: LeaveRequestResponseDto | undefined, word: DayWord): AwayKind {
  if (leave) {
    if (leave.durationType === 'half_day_am') return { kind: 'morning' }
    if (leave.durationType === 'half_day_pm') return { kind: 'afternoon' }
    return { kind: 'leave', type: leave.leaveType }
  }
  return word.kind === 'absent' ? { kind: 'absent' } : { kind: 'away' }
}

/** When the person is back: later today, or the next day the school is open after the leave ends. */
export type Back = { kind: 'today' } | { kind: 'tomorrow'; day: string } | { kind: 'on'; day: string }

export function backOf(leave: LeaveRequestResponseDto | undefined, today: string, isOpen: (day: string) => boolean): Back | undefined {
  if (!leave) return undefined
  const end = leave.endDate.slice(0, 10)
  if (leave.durationType === 'half_day_am' && end <= today) return { kind: 'today' }
  let day = addIsoDays(end < today ? today : end, 1)
  for (let i = 0; i < 60 && !isOpen(day); i++) day = addIsoDays(day, 1)
  return day === addIsoDays(today, 1) ? { kind: 'tomorrow', day } : { kind: 'on', day }
}

export interface TodayRow {
  row: PersonRow
  place: 'away' | 'unmarked'
  away?: AwayKind
  back?: Back
}

/**
 * The people away in the order their leave was asked for (the leave read's own order on a tie), then
 * anyone away without leave in roster order.
 */
export function byLeaveAsked(rows: readonly PersonRow[], leaveOf: (row: PersonRow) => LeaveRequestResponseDto | undefined, leaveOrder: readonly LeaveRequestResponseDto[]): PersonRow[] {
  const at = new Map(leaveOrder.map((l, i) => [l.leaveId, i]))
  const key = (r: PersonRow) => {
    const l = leaveOf(r)
    return l ? [l.createdAt ?? '', at.get(l.leaveId) ?? Number.MAX_SAFE_INTEGER] as const : (['\uffff', Number.MAX_SAFE_INTEGER] as const)
  }
  return [...rows].sort((a, b) => {
    const [ka, ia] = key(a)
    const [kb, ib] = key(b)
    return ka < kb ? -1 : ka > kb ? 1 : ia - ib
  })
}

/** The card's rows: whoever isn't in yet comes first in roster order, then the people away in the order given. */
export function todayRows(rows: readonly PersonRow[], placeOf: (row: PersonRow) => DayPlace, awayOf: (row: PersonRow) => { away: AwayKind; back?: Back }, awayOrder: (rows: PersonRow[]) => PersonRow[] = (r) => r): TodayRow[] {
  const notIn = rows.filter((r) => placeOf(r) === 'unmarked').map((row): TodayRow => ({ row, place: 'unmarked' }))
  const away = awayOrder(rows.filter((r) => placeOf(r) === 'away')).map((row): TodayRow => ({ row, place: 'away', ...awayOf(row) }))
  return [...notIn, ...away]
}
