/**
 * The exam-name suggestion (plan §4.2): "First Terminal Exam" from the term's
 * place in the year for terminals, "{type} · {term}" otherwise, the year added for a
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
  gradeSuffix,
  isWholeSchool,
  termTypeCount,
}: {
  type: string
  term?: Pick<Term, 'name' | 'sequence' | 'order'>
  yearLabel?: string
  existing: readonly string[]
  words: NameWords
  /** Formatted grade label, e.g. "Grades 9–10" or "Grade 9". Omitted when whole school. */
  gradeSuffix?: string
  isWholeSchool?: boolean
  /** Number of exams of the same type already in this term (for Unit Test 1, 2…). */
  termTypeCount?: number
}): string {
  let base: string
  const place = term ? (term.order ?? term.sequence) : 0
  if (type === 'terminal' && term && words.ordinals[place - 1]) {
    base = `${words.ordinals[place - 1]} ${words.typeLabel}`
  } else if (type === 'unit_test' || type === 'monthly_test') {
    const n = (termTypeCount ?? 0) + 1
    base = `${words.typeLabel} ${n}`
  } else if (type === 'final' || type === 'send_up' || type === 'pre_board') {
    base = yearLabel ? `${words.typeLabel} ${yearLabel}` : words.typeLabel
  } else {
    base = term ? `${term.name} ${words.typeLabel}` : words.typeLabel
  }
  if (!isWholeSchool && gradeSuffix) {
    base = `${base} – ${gradeSuffix}`
  }
  const taken = new Set(existing.map((n) => n.trim().toLowerCase()))
  if (!taken.has(base.toLowerCase())) return base
  for (let i = 2; i < 50; i++) {
    const next = `${base} (${i})`
    if (!taken.has(next.toLowerCase())) return next
  }
  return base
}
