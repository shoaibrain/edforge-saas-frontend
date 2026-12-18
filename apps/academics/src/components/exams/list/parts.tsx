/**
 * The Exams list's own marks: the start date that leads each row, the
 * five-step lifecycle bar beside it, and the lifecycle strip of the next
 * exam and the quick look (Draft, Scheduled, Marking, Results, Published).
 */
import { Check } from 'lucide-react'
import type { ExamStatus } from '@aibrains/shared-types'
import { cn } from '@edforge/ui'
import { STAGES, stageIndex, type DayParts } from '../../../lib/exams/exam-list'
import { useAcademicsI18n } from '../../../lib/i18n'

/** The row's lead: the start day over its month; a planned exam shows "–" over the month. */
export function DateLead({ parts, planned, className }: { parts: DayParts; planned?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('flex w-14 flex-none flex-col leading-[1.15]', className)}>
      <b className="text-lg font-bold tabular-nums text-text-primary">{planned ? '–' : parts.day}</b>
      <span className="text-xs text-text-secondary">{parts.month}</span>
    </span>
  )
}

/** The five-step bar with the stage as a word under it. */
export function StageBar({ status }: { status: ExamStatus }) {
  const { t } = useAcademicsI18n()
  const at = stageIndex(status)
  return (
    <span className="flex w-42.5 flex-col gap-1">
      <span aria-hidden="true" className="flex gap-0.75">
        {STAGES.map((s, i) => (
          <i key={s} className={cn('h-1.5 w-5.5 rounded-full', i <= at ? 'bg-text-secondary' : 'bg-track')} />
        ))}
      </span>
      <span className="text-xs text-text-secondary">{t(`examModule.list.stage.${status}`)}</span>
    </span>
  )
}

/** The lifecycle strip: done steps ticked, the current one ringed; on a phone, a bar and "step 2 of 5". */
export function ExamSteps({ status, compact }: { status: ExamStatus; compact?: boolean }) {
  const { t, formatNumber } = useAcademicsI18n()
  const at = stageIndex(status)
  const word = (s: ExamStatus) => t(`examModule.list.stage.${s}`)
  if (compact)
    return (
      <div role="group" aria-label={t('examModule.list.stage.label')} className="flex flex-col gap-1">
        <span aria-hidden="true" className="flex gap-0.75">
          {STAGES.map((s, i) => (
            <i key={s} className={cn('h-1.5 flex-1 rounded-full', i <= at ? 'bg-text-secondary' : 'bg-track')} />
          ))}
        </span>
        <span className="text-phone-footnote leading-4.5 text-text-primary">
          <b className="font-semibold">{word(status)}</b>{' '}
          <span className="text-text-secondary">· {t('examModule.list.stage.step', { n: formatNumber(at + 1), total: formatNumber(STAGES.length) })}</span>
        </span>
      </div>
    )
  return (
    <ol aria-label={t('examModule.list.stage.label')} className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0">
      {STAGES.map((s, i) => (
        <li key={s} aria-current={i === at ? 'step' : undefined} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden="true" className="h-[1.5px] w-5 bg-separator" />}
          <span
            className={cn(
              'flex items-center gap-1.5 text-sm',
              i < at ? 'text-text-secondary' : i === at ? 'font-semibold text-text-primary' : 'text-text-tertiary',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid h-5 w-5 flex-none place-items-center rounded-full',
                i < at ? 'bg-text-secondary text-background-secondary' : i === at ? 'border-2 border-text-primary' : 'border-[1.5px] border-text-tertiary',
              )}
            >
              {i < at && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
            {word(s)}
          </span>
        </li>
      ))}
    </ol>
  )
}
