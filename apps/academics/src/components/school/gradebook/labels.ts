import { longDate } from '../../../lib/school-date'
import type { ExamState, TermExam } from '../../../lib/school/gradebook'
import type { MarkingStatus } from '../../../lib/school/marks'

type Translate = (key: string, values?: Record<string, unknown>) => string

export const STATUS_CHIP: Record<MarkingStatus, string> = {
  not_started: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  marking: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  ready: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  finalized: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
}

export function examLabel(state: ExamState, exam: TermExam | null, t: Translate, calendar: string): string {
  if (state === 'scheduled' && exam?.startDate) return t('school.gradebook.exam.scheduledOn', { date: longDate(exam.startDate, calendar) })
  return t(`school.gradebook.exam.${state}`)
}
