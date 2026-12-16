/**
 * Figures that more than one screen shows (#1098, parity spec #864): each is
 * counted here once, and the Today page and the module pages both read it.
 */
import type { PaymentsSummary } from './payment'

/**
 * Payments that came in: completed, partly refunded and refunded ones. A
 * refunded payment did reach the school and is a row in Payments, so it is
 * counted; the money shown beside it (`netCollected`) is net of refunds.
 */
export function paymentsReceivedCount(s: Pick<PaymentsSummary, 'completed' | 'partiallyRefunded' | 'refunded'>): number {
  return s.completed.count + s.partiallyRefunded.count + s.refunded.count
}

/** Closed with its results generated: the exams whose draft cards can be published. */
export function examResultsBuilt(exam: { status: string; resultGenerationStatus?: string }): boolean {
  return exam.status === 'closed' && exam.resultGenerationStatus === 'generated'
}

/**
 * Ready to publish: results built and draft cards left. An exam whose draft
 * cards are not counted (`draftCards` not a number) still counts as ready;
 * never read as 0.
 */
export function examReadyToPublish(exam: { status: string; resultGenerationStatus?: string }, draftCards: number | undefined): boolean {
  return examResultsBuilt(exam) && (typeof draftCards === 'number' ? draftCards > 0 : true)
}

/**
 * The classrooms expected to take attendance today: the attendance overview's
 * classrooms that are expected today and, when the year's open classrooms are
 * known, among them (the overview also lists old homeroom rows with no
 * course). `open` is null when the classroom list could not be read; the
 * overview's own list then stands.
 */
export function classroomsExpectedToday<S extends { sectionId: string; expected?: boolean }>(
  sections: readonly S[],
  open: ReadonlySet<string> | null,
): S[] {
  return sections.filter((s) => s.expected !== false && (!open || open.has(s.sectionId)))
}
