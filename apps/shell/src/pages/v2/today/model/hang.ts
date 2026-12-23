/**
 * Today's one idea for leaders (P-0): each thing that needs someone hangs off
 * the hour it is due; what has no hour goes to Not on the clock. Pure: the
 * spine rows and the day's items in, the rows with their items and the side
 * list out. Quiet later periods then fold into one row.
 */
import { minutesOf } from '../../../../lib/teacher-day'
import { foldQuiet, type SpineRow } from './day-spine'

export type Tone = 'warning' | 'danger'

export interface DayItem {
  key: string
  /** "HH:MM" 24-hour, when the item is due; absent when it has no hour. */
  at?: string
  /** Hang on a named period instead of a time (a class with no teacher in Period 2). */
  periodId?: string
  /** Hang on home time (decide leave before staff go home). */
  atDismissal?: boolean
  tone?: Tone
}

export interface HungRow<I extends DayItem> extends SpineRow {
  items: I[]
}

export interface HungDay<I extends DayItem> {
  rows: HungRow<I>[]
  offClock: I[]
}

function rowFor<I extends DayItem>(rows: HungRow<I>[], it: I): HungRow<I> | undefined {
  if (it.atDismissal) return rows.find((r) => r.st === 'end')
  if (it.periodId) return rows.find((r) => r.periodId === it.periodId)
  if (!it.at) return undefined
  const at = minutesOf(it.at)
  if (Number.isNaN(at)) return undefined
  const timed = rows.filter((r) => r.st !== 'end')
  const hit = timed.find((r) => minutesOf(r.start) <= at && at < minutesOf(r.end))
  if (hit) return hit
  return at >= minutesOf(timed[timed.length - 1]?.end ?? '00:00') ? rows.find((r) => r.st === 'end') : undefined
}

export function hangDay<I extends DayItem>(spine: readonly SpineRow[], items: readonly I[]): HungDay<I> {
  const rows: HungRow<I>[] = spine.map((r) => ({ ...r, items: [] }))
  const offClock: I[] = []
  for (const it of items) {
    const row = rowFor(rows, it)
    if (row) row.items.push(it)
    else offClock.push(it)
  }
  for (const r of rows) r.items.sort((a, b) => minutesOf(a.at ?? r.start) - minutesOf(b.at ?? r.start))
  const busy = new Set(rows.filter((r) => r.items.length).map((r) => r.key))
  const folded = foldQuiet(rows, (r) => busy.has(r.key)) as HungRow<I>[]
  return { rows: folded.map((r) => ({ ...r, items: r.items ?? [] })), offClock }
}
