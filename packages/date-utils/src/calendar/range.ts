/** BS months and years as AD day ranges, and the cache key a calendar read uses for one. */
import { bsToAD, getDaysInBSMonth, isValidBSDate } from '../converter'

export interface IsoRange {
  /** First AD day, YYYY-MM-DD. */
  start: string
  /** Last AD day, inclusive. */
  end: string
}

const pad = (n: number) => String(n).padStart(2, '0')

function adIso(year: number, month: number, day: number): string {
  const d = bsToAD({ year, month, day })
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * The AD days a BS month covers (month 1–12), or the whole BS year (1 Baishakh to the last of
 * Chaitra) when `month` is left out. Null outside BS 2000–2090.
 */
export function bsRange(year: number, month?: number): IsoRange | null {
  const first = month ?? 1
  const last = month ?? 12
  if (!isValidBSDate({ year, month: first, day: 1 }) || !isValidBSDate({ year, month: last, day: 1 })) return null
  return { start: adIso(year, first, 1), end: adIso(year, last, getDaysInBSMonth(year, last)) }
}

/** A stable cache key for one school's read of a range: "school-1|2026-11-16..2026-12-15", plus any extra parts. */
export function rangeKey(schoolId: string, range: IsoRange, ...parts: readonly string[]): string {
  return [schoolId, `${range.start}..${range.end}`, ...parts].join('|')
}
