/**
 * What a payer owes at the counter (S1-11): every owed line, but a line that
 * repeats a fee the child already carries on an older invoice counts once.
 * The desktop counter and the phone counter both show this total, so one
 * family never sees two figures.
 */
export interface CounterOwedLine {
  owed: number
  /** Repeats a fee the child already carries on an older invoice. */
  duplicate: boolean
}

export function counterOwed(lines: readonly CounterOwedLine[]): number {
  return lines.reduce((n, l) => (l.duplicate ? n : n + l.owed), 0)
}

export interface CounterLateLine extends CounterOwedLine {
  /** Days past its due date; 0 or less when not late. */
  daysLate: number
}

/**
 * What a payer owes that is late (S3-11, W2-D1): the late lines' total by the
 * same rule as `counterOwed` (a repeated fee counts once), and the oldest
 * line's days late. Both counters show it.
 */
export function counterLate(lines: readonly CounterLateLine[]): { amount: number; days: number } {
  const late = lines.filter((l) => l.daysLate > 0 && !l.duplicate)
  return { amount: late.reduce((n, l) => n + l.owed, 0), days: late.reduce((n, l) => Math.max(n, l.daysLate), 0) }
}
