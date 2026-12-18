import { longDate } from '../../../lib/school-date'
import type { ExamState, TermExam } from '../../../lib/school/gradebook'
import type { MarkingStatus } from '../../../lib/school/marks'

type Translate = (key: string, values?: Record<string, unknown>) => string

export const STATUS_CHIP: Record<MarkingStatus, string> = {
  not_started: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  marking: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  ready: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  finalized: 'bg-[rgb(var(--area-academics-soft))] text-[rgb(var(--area-academics-ink))]',
}

export function examLabel(state: ExamState, exam: TermExam | null, t: Translate, calendar: string): string {
  if (state === 'scheduled' && exam?.startDate) return t('school.gradebook.exam.scheduledOn', { date: longDate(exam.startDate, calendar) })
  return t(`school.gradebook.exam.${state}`)
}
