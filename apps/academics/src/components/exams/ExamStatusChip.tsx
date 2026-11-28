/** The exam's status in words on its crayon tone (draft grey, scheduled blue, in progress orange, closed violet, published teal). */
import type { ExamStatus } from '@aibrains/shared-types'
import { cn } from '@edforge/ui'
import { EXAM_STATUS_TONE, type ExamTone } from '../../lib/exams/status'
import { useAcademicsI18n } from '../../lib/i18n'

const TONE: Record<ExamTone, string> = {
  neutral: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  blue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  violet: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  teal: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
}

export function ExamStatusChip({ status, label, className }: { status: ExamStatus; label?: string; className?: string }) {
  const { t } = useAcademicsI18n()
  return <span className={cn('inline-flex h-6 items-center whitespace-nowrap rounded-md px-2 text-xs font-semibold', TONE[EXAM_STATUS_TONE[status]], className)}>{label ?? t(`examModule.status.${status}`)}</span>
}
