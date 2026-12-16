import { addIsoDays } from '@edforge/date-utils'

export type RecentDayState = 'present' | 'absent' | 'late' | 'upcoming' | 'none'

export interface RecentDay {
  date: string
  state: RecentDayState
  /** The stored mark, when there is one. */
  status: string | null
}

const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay()

/** A day's mark as one of the calendar's shapes. */
export function dayState(status: string | null | undefined): RecentDayState {
  if (!status) return 'none'
  if (status === 'present' || status === 'remote') return 'present'
  if (status === 'absent' || status === 'excused') return 'absent'
  return 'late'
}

/**
 * The last `count` school weeks up to today, oldest first: one row per week,
 * one cell per school day (weekday numbers, 0 = Sunday, in the school's order).
 * Days after today are "upcoming"; a past day with no mark stays "none".
 */
export function recentWeeks(marks: ReadonlyMap<string, string>, today: string, schoolDays: readonly number[], count: number): RecentDay[][] {
  if (!schoolDays.length || count < 1) return []
  const first = schoolDays[0]!
  const weekStart = addIsoDays(today, -((weekday(today) - first + 7) % 7))
  return Array.from({ length: count }, (_, row) => {
    const start = addIsoDays(weekStart, -7 * (count - 1 - row))
    return schoolDays.map((d) => {
      const date = addIsoDays(start, (d - first + 7) % 7)
      const status = marks.get(date) ?? null
      return { date, status, state: date > today ? 'upcoming' : dayState(status) }
    })
  })
}
