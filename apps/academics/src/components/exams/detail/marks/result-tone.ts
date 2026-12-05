import type { MarkRowState } from '../../../../lib/exams/marks'

/** The result chip's colour: green passes, amber a part below pass, red marks to check, blue a student not taking the paper. Always with its word. */
export const RESULT_TONE: Record<MarkRowState, string> = {
  passed: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
  belowPart: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  invalid: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
  incomplete: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
  notMarked: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  notTaking: 'bg-[rgb(var(--state-info-bg))] text-[rgb(var(--state-info-fg))]',
}
