/**
 * A BS month as weeks of seven days, for a month grid. Months run 29 to 32
 * days and never line up with AD months, so the grid is built from the BS
 * first day through the converter wrappers, then counted day by day.
 */
import { bsToAD, getDaysInBSMonth, isValidBSDate } from '../converter'
import { addIsoDays } from '../school-date'
import type { BSDate } from '../types'

export interface CalendarCell {
  bs: BSDate
  /** The AD calendar day, YYYY-MM-DD. */
  ad: string
  /** False for the days of the months before and after that fill the first and last weeks. */
  inMonth: boolean
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number
}

const pad = (n: number) => String(n).padStart(2, '0')

function shift(year: number, month: number, by: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + by
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

/** Weeks × 7 cells for BS `year`/`month` (1–12); empty outside BS 2000–2090. */
export function bsMonthMatrix(year: number, month: number, weekStartsOn = 0): CalendarCell[][] {
  if (!isValidBSDate({ year, month, day: 1 })) return []
  const first = bsToAD({ year, month, day: 1 })
  const firstIso = `${first.getFullYear()}-${pad(first.getMonth() + 1)}-${pad(first.getDate())}`
  const firstWeekday = first.getDay()
  const days = getDaysInBSMonth(year, month)
  const lead = (firstWeekday - (weekStartsOn % 7) + 7) % 7
  const total = Math.ceil((lead + days) / 7) * 7
  const prev = shift(year, month, -1)
  const next = shift(year, month, 1)
  const prevDays = getDaysInBSMonth(prev.year, prev.month)

  const weeks: CalendarCell[][] = []
  for (let i = 0; i < total; i++) {
    const offset = i - lead
    const bs: BSDate =
      offset < 0
        ? { ...prev, day: prevDays + offset + 1 }
        : offset >= days
          ? { ...next, day: offset - days + 1 }
          : { year, month, day: offset + 1 }
    if (i % 7 === 0) weeks.push([])
    weeks[weeks.length - 1].push({
      bs,
      ad: addIsoDays(firstIso, offset),
      inMonth: offset >= 0 && offset < days,
      weekday: (firstWeekday + offset + 700) % 7,
    })
  }
  return weeks
}
