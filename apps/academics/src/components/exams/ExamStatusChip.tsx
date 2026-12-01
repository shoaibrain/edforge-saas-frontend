/** The exam's status in words on its crayon tone (draft grey, scheduled blue, in progress orange, closed violet, published teal). */
import type { ExamStatus } from '@aibrains/shared-types'
import { cn } from '@edforge/ui'
import { EXAM_STATUS_TONE, type ExamTone } from '../../lib/exams/status'
import { useAcademicsI18n } from '../../lib/i18n'

const TONE: Record<ExamTone, string> = {
  neutral: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  blue: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  orange: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  violet: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  teal: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
}

export function ExamStatusChip({ status, label, className }: { status: ExamStatus; label?: string; className?: string }) {
  const { t } = useAcademicsI18n()
  return <span className={cn('inline-flex h-6 items-center whitespace-nowrap rounded-md px-2 text-xs font-semibold', TONE[EXAM_STATUS_TONE[status]], className)}>{label ?? t(`examModule.status.${status}`)}</span>
}
