import { bsToGregorian, getBsMonthDays } from '@edforge/date-utils'

export interface TermSpan {
  id: string
  name: string
  /** BS month, 1 (Baisakh) to 12 (Chaitra). */
  startMonth: number
  endMonth: number
}

export interface TermRange {
  from: { year: number; month: number; day: number }
  to: { year: number; month: number; day: number }
  /** AD calendar days, YYYY-MM-DD, both ends included. */
  fromAD: string
  toAD: string
}

export const MAX_TERMS = 4

/** The month each term owns, or -1 for a month no term covers. */
export function termOfMonth(terms: readonly TermSpan[]): number[] {
  return Array.from({ length: 12 }, (_, i) => terms.findIndex((t) => i + 1 >= t.startMonth && i + 1 <= t.endMonth))
}

/**
 * Moves the boundary after term `index` by whole months. Both terms keep at
 * least one month, so no term is ever left empty.
 */
export function moveTermBoundary(terms: readonly TermSpan[], index: number, delta: number): TermSpan[] {
  const left = terms[index]
  const right = terms[index + 1]
  if (!left || !right || !delta) return [...terms]
  const end = Math.min(Math.max(left.endMonth + delta, left.startMonth), right.endMonth - 1)
  if (end === left.endMonth) return [...terms]
  return terms.map((t, i) =>
    i === index ? { ...t, endMonth: end } : i === index + 1 ? { ...t, startMonth: end + 1 } : t,
  )
}

/** Splits the twelve months into `names.length` (1–4) terms, as evenly as whole months allow. */
export function splitYear(names: readonly string[]): TermSpan[] {
  const count = Math.min(Math.max(names.length, 1), MAX_TERMS)
  const base = Math.floor(12 / count)
  const extra = 12 % count
  let start = 1
  return names.slice(0, count).map((name, i) => {
    const length = base + (i < extra ? 1 : 0)
    const term = { id: `term-${i + 1}`, name, startMonth: start, endMonth: start + length - 1 }
    start += length
    return term
  })
}

const iso = (year: number, month: number, day: number) => bsToGregorian(year, month, day).slice(0, 10)

/** A term's first and last BS day, and the same days in AD. */
export function termRange(bsYear: number, term: Pick<TermSpan, 'startMonth' | 'endMonth'>): TermRange {
  const lastDay = getBsMonthDays(bsYear, term.endMonth)
  return {
    from: { year: bsYear, month: term.startMonth, day: 1 },
    to: { year: bsYear, month: term.endMonth, day: lastDay },
    fromAD: iso(bsYear, term.startMonth, 1),
    toAD: iso(bsYear, term.endMonth, lastDay),
  }
}
