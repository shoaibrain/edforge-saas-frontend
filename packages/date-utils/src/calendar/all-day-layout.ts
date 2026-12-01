/**
 * Packs all-day items into lanes per week row of a month grid: each item gets a
 * start column, a span and a lane; items past `maxLanes` count towards "+N more"
 * on every day they cover.
 */

export interface AllDayItem {
  id: string
  /** First AD day, YYYY-MM-DD. */
  start: string
  /** Last AD day, inclusive; the start day when left out. */
  end?: string
}

export interface AllDaySegment<T extends AllDayItem> {
  item: T
  /** 0-based column in the week row. */
  column: number
  /** Days covered in this row, 1–7. */
  span: number
  lane: number
  /** The item began in an earlier row. */
  continuesBefore: boolean
  /** The item goes on into a later row. */
  continuesAfter: boolean
}

export interface AllDayWeek<T extends AllDayItem> {
  /** Segments in lanes below `maxLanes`, by lane then column. */
  segments: AllDaySegment<T>[]
  /** Per column: how many items are hidden past `maxLanes`. */
  hidden: number[]
  /** Lanes in use, at most `maxLanes`. */
  lanes: number
}

/** `weeks` are the grid's rows of AD days (e.g. `bsMonthMatrix` cells); `maxLanes` defaults to 3. */
export function layoutAllDay<T extends AllDayItem>(
  items: readonly T[],
  weeks: readonly (readonly { ad: string }[])[],
  maxLanes = 3,
): AllDayWeek<T>[] {
  const sorted = [...items]
    .map((item) => ({ item, end: item.end && item.end > item.start ? item.end : item.start }))
    .sort((a, b) => (a.item.start === b.item.start ? (a.end < b.end ? 1 : a.end > b.end ? -1 : 0) : a.item.start < b.item.start ? -1 : 1))

  return weeks.map((week) => {
    const days = week.map((c) => c.ad)
    const first = days[0]
    const last = days[days.length - 1]
    const taken: boolean[][] = []
    const segments: AllDaySegment<T>[] = []
    const hidden = days.map(() => 0)
    let lanes = 0
    for (const { item, end } of sorted) {
      if (!first || end < first || item.start > last) continue
      const column = item.start < first ? 0 : days.indexOf(item.start)
      const lastColumn = end > last ? days.length - 1 : days.indexOf(end)
      if (column < 0 || lastColumn < column) continue
      let lane = 0
      while (taken[lane]?.slice(column, lastColumn + 1).some(Boolean)) lane++
      if (lane >= maxLanes) {
        for (let c = column; c <= lastColumn; c++) hidden[c]++
        continue
      }
      taken[lane] ??= days.map(() => false)
      for (let c = column; c <= lastColumn; c++) taken[lane][c] = true
      lanes = Math.max(lanes, lane + 1)
      segments.push({
        item,
        column,
        span: lastColumn - column + 1,
        lane,
        continuesBefore: item.start < first,
        continuesAfter: end > last,
      })
    }
    segments.sort((a, b) => a.lane - b.lane || a.column - b.column)
    return { segments, hidden, lanes }
  })
}
