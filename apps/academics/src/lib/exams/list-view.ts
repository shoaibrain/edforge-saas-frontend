import type { ExamResponseDto } from '@aibrains/shared-types'
import { termById, termContaining, type Term } from './dates'

/** The term an exam belongs to: its own term, else the one its first day falls in. */
export function termOf(exam: Pick<ExamResponseDto, 'termId' | 'startDate'>, terms: readonly Term[]): Term | undefined {
  return termById(terms, exam.termId) ?? termContaining(terms, exam.startDate)
}
