/** The school week in display order, with the weekly day off flagged rather than hidden. */

export interface SchoolWeekDay {
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number
  /** Not a school day: Saturday in a Sun–Fri school. */
  off: boolean
}

/** Seven days from `weekStartsOn` (Sunday by default); a day missing from `schoolDays` is `off`. */
export function schoolWeek(schoolDays: readonly number[], weekStartsOn = 0): SchoolWeekDay[] {
  const open = new Set(schoolDays.map((d) => ((d % 7) + 7) % 7))
  return Array.from({ length: 7 }, (_, i) => {
    const weekday = (weekStartsOn + i) % 7
    return { weekday, off: !open.has(weekday) }
  })
}
