/**
 * The schedule's reading of a day (CL-6): one group a day, all-day items first
 * and then by the clock, with a run of like items folded into one row.
 */
import { compareItems, type CalendarItem } from './feed'
import type { KindRegistry } from './kinds'
import { LAYERS } from './kinds'
import type { BellPeriod } from './week-layout'

export interface ScheduleDay {
  /** ISO day. */
  date: string
  /** "Today", "Tomorrow", "Friday". */
  name: string
  /** "February 10". */
  day: string
  /** "Wednesday, February 10", for a screen reader. */
  label: string
  /** School is closed: the day reads "No school" with this reason ("Saturday"). */
  closed?: string
  /** Closed, and not worth a line of its own (the second day of a weekend). */
  skip?: boolean
}

export interface ScheduleGroup {
  day: ScheduleDay
  rows: CalendarItem[]
}

/** What is on one day, in the order a list reads it. A row's id is the item its quick look opens. */
export function dayRows(items: readonly CalendarItem[], date: string, kinds: KindRegistry): CalendarItem[] {
  const folds = new Set<string>()
  const on = items.filter((item) => item.start <= date && date <= (item.end ?? item.start))
  // The row a run folds into says what its all-day line would.
  const said = new Set(on.flatMap((item) => item.fold?.opens ?? []))
  const rows = on.flatMap((item): CalendarItem[] => {
    if (item.opens !== undefined && said.has(item.opens)) return []
    if (!item.fold) return [item]
    const { key, opens, title, where, who } = item.fold
    if (folds.has(key)) return []
    folds.add(key)
    return [{ ...item, id: opens, title, short: undefined, where, who, status: undefined }]
  })
  const rank = (item: CalendarItem) => LAYERS.findIndex((layer) => layer.id === kinds.layerOf(item.kind))
  return rows.sort(
    (a, b) =>
      Number(a.startMinute !== undefined) - Number(b.startMinute !== undefined) ||
      (a.startMinute ?? 0) - (b.startMinute ?? 0) ||
      rank(a) - rank(b) ||
      compareItems({ ...a, start: date }, { ...b, start: date }),
  )
}

/**
 * The days a list draws. Today always shows, even with nothing on; any other
 * day shows when something is on it, or when school is closed and nothing is
 * being looked for.
 */
export function scheduleGroups(input: {
  days: readonly ScheduleDay[]
  items: readonly CalendarItem[]
  kinds: KindRegistry
  today: string
  finding?: boolean
}): ScheduleGroup[] {
  const { days, items, kinds, today, finding } = input
  return days.flatMap((day) => {
    if (day.skip) return []
    if (day.closed !== undefined) return finding ? [] : [{ day, rows: [] }]
    const rows = dayRows(items, day.date, kinds)
    return rows.length > 0 || day.date === today ? [{ day, rows }] : []
  })
}

/** Where a time falls on the bell: a period or break by name, before school, after school, or between two of them. */
export function periodAt(minute: number, bell: readonly BellPeriod[]): { name: string } | 'before' | 'after' | undefined {
  if (bell.length === 0) return undefined
  const on = bell.find((period) => minute >= period.start && minute < period.end)
  if (on) return { name: on.name }
  if (minute < Math.min(...bell.map((period) => period.start))) return 'before'
  if (minute >= Math.max(...bell.map((period) => period.end))) return 'after'
  return undefined
}
