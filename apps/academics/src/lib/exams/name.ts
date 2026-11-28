/**
 * The exam-name suggestion (plan §4.2): "First Terminal Exam" from the term's
 * sequence for terminals, "{type} · {term}" otherwise, the year added for a
 * Final; never a name the year already has.
 */
import type { Term } from './dates'

export interface NameWords {
  /** Ordinal words by sequence, e.g. ['First', 'Second', 'Third', 'Fourth']. */
  ordinals: readonly string[]
  /** The type's label, e.g. "Terminal Exam", "Unit Test". */
  typeLabel: string
}

export function suggestExamName({
  type,
  term,
  yearLabel,
  existing,
  words,
}: {
  type: string
  term?: Pick<Term, 'name' | 'sequence'>
  yearLabel?: string
  existing: readonly string[]
  words: NameWords
}): string {
  let base: string
  if (type === 'terminal' && term && words.ordinals[term.sequence - 1]) base = `${words.ordinals[term.sequence - 1]} ${words.typeLabel}`
  else if (type === 'final' || type === 'send_up' || type === 'pre_board') base = yearLabel ? `${words.typeLabel} ${yearLabel}` : words.typeLabel
  else base = term ? `${words.typeLabel} · ${term.name}` : words.typeLabel
  const taken = new Set(existing.map((n) => n.trim().toLowerCase()))
  if (!taken.has(base.toLowerCase())) return base
  for (let i = 2; i < 50; i++) {
    const next = `${base} (${i})`
    if (!taken.has(next.toLowerCase())) return next
  }
  return base
}
