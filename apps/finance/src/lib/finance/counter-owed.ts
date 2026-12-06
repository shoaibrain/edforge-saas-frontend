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
