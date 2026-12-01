/** Which row is happening now, how much of it has passed and how long is left. */
import { minutesOf } from './period-day'

export interface NowPeriod<R> {
  row: R
  index: number
  /** 0 to 1. */
  elapsed: number
  /** Whole minutes left, rounded up. */
  minutesLeft: number
}

function clockMinutes(now: Date | string, timeZone?: string): number {
  if (typeof now === 'string') return minutesOf(now)
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now)
      const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
      return part('hour') * 60 + part('minute') + part('second') / 60
    } catch {
      // An unknown zone reads the device's clock.
    }
  }
  return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60
}

/**
 * The row whose start ≤ now < end. `now` is a Date (read in `timeZone`, the
 * school's, when given) or a clock time "HH:mm". Null outside every row.
 */
export function nowPeriod<R extends { startTime: string; endTime: string }>(
  rows: readonly R[],
  now: Date | string,
  timeZone?: string,
): NowPeriod<R> | null {
  const at = clockMinutes(now, timeZone)
  if (Number.isNaN(at)) return null
  for (let index = 0; index < rows.length; index++) {
    const start = minutesOf(rows[index].startTime)
    const end = minutesOf(rows[index].endTime)
    if (at >= start && at < end) {
      return { row: rows[index], index, elapsed: (at - start) / (end - start), minutesLeft: Math.ceil(end - at - 1e-9) }
    }
  }
  return null
}
