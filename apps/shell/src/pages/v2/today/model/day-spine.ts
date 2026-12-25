/**
 * The school day as a leader's Today draws it (Shell Today, P-0): the bell
 * schedule's periods in order, each marked past, now, next or later, the
 * breaks between them, and home time when the last period ends. Pure, from
 * the school's class periods and the time in the school's zone.
 */
import { minutesOf, type DayPeriod } from '../../../../lib/teacher-day'

type SpineState = 'past' | 'now' | 'next' | 'brk' | 'later' | 'end'

export interface SpineRow {
  key: string
  /** "HH:MM", 24-hour: when the row starts. */
  start: string
  end: string
  /** The period's name, or the names a merged row spans. */
  name: string
  /** The last name, when quiet later periods fold into one row. */
  through?: string
  periodId: string | null
  st: SpineState
  isBreak: boolean
  /** How far through the period now is, 0 to 100; only on the row that is now. */
  p?: number
  /** Minutes until the bell that ends the row that is now. */
  bellIn?: number
}

const BREAKS = new Set(['lunch', 'recess'])

/**
 * The periods of one bell schedule. A school with several named sets (shifts)
 * runs the one on now, else the next to start, else the last to end; a period
 * in no set belongs to none of the shifts.
 */
function oneSet<T extends DayPeriod & { periodSet?: string }>(periods: readonly T[], at: number): T[] {
  const sorted = [...periods].sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime) || (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  const sets = [...new Set(sorted.flatMap((p) => (p.periodSet ? [p.periodSet] : [])))]
  if (sets.length < 2) return sorted
  const spans = sets.map((set) => {
    const own = sorted.filter((p) => p.periodSet === set)
    return { own, start: minutesOf(own[0]!.startTime), end: Math.max(...own.map((p) => minutesOf(p.endTime))) }
  })
  const shown = spans.find((s) => s.start <= at && at < s.end) ?? spans.find((s) => s.start > at) ?? spans.reduce((a, b) => (b.end > a.end ? b : a))
  return shown.own
}

/**
 * The day's rows, or an empty list when the bell schedule has no timed
 * period. Passing time is left out; home time follows the last period.
 */
export function daySpine(periods: ReadonlyArray<DayPeriod & { periodSet?: string }>, now: string): SpineRow[] {
  const at = minutesOf(now)
  const list = oneSet(periods, at).filter((p) => p.periodType !== 'passing' && !Number.isNaN(minutesOf(p.startTime)) && !Number.isNaN(minutesOf(p.endTime)))
  if (list.length === 0) return []
  let nextTaken = false
  const rows: SpineRow[] = list.map((p) => {
    const start = minutesOf(p.startTime)
    const end = minutesOf(p.endTime)
    const isBreak = BREAKS.has(p.periodType)
    const row: SpineRow = { key: p.periodId, start: p.startTime, end: p.endTime, name: p.classPeriodName, periodId: p.periodId, st: 'later', isBreak }
    if (end <= at) row.st = 'past'
    else if (start <= at) {
      row.st = 'now'
      row.p = Math.round(((at - start) / Math.max(1, end - start)) * 100)
      row.bellIn = end - at
    } else if (isBreak) row.st = 'brk'
    else if (!nextTaken) {
      row.st = 'next'
      nextTaken = true
    }
    return row
  })
  const last = list[list.length - 1]
  rows.push({ key: 'home', start: last.endTime, end: last.endTime, name: '', periodId: null, st: 'end', isBreak: false })
  return rows
}

/**
 * Later periods with nothing hung on them fold into one row ("Periods 4 to
 * 6"), so the day reads as what matters. `busy` says which rows carry items.
 */
export function foldQuiet(rows: readonly SpineRow[], busy: (row: SpineRow) => boolean): SpineRow[] {
  const out: SpineRow[] = []
  for (const row of rows) {
    const prev = out[out.length - 1]
    const quiet = row.st === 'later' && !row.isBreak && !busy(row)
    if (quiet && prev && prev.st === 'later' && !prev.isBreak && !busy(prev)) {
      out[out.length - 1] = { ...prev, key: `${prev.key}+${row.key}`, end: row.end, through: row.name }
      continue
    }
    out.push(row)
  }
  return out
}
