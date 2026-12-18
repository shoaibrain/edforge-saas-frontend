/** The exam's facts line: "31 papers · 9 classes · 5 to 12 Poush", the figures in ink. */
import type { ExamResponseDto } from '@aibrains/shared-types'
import { cn } from '@edforge/ui'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import { daySpan } from '../../../lib/exams/routine'
import { useAcademicsI18n } from '../../../lib/i18n'

export function ExamFacts({ ctx, exam, papers, className }: { ctx: ExamsContext; exam: ExamResponseDto; papers: number; className?: string }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.page.facts.${key}`, o)
  const classes = exam.gradeLevels?.length ?? 0
  const s = daySpan(exam.startDate, exam.endDate, ctx.calendar, ctx.lang)
  const span = exam.startDate === exam.endDate ? `${s.from} ${s.fromMonth}` : s.month ? k('span', { ...s }) : k('spanAcross', { ...s })
  return (
    <p className={cn('m-0 text-sm leading-5.5 text-text-secondary tabular-nums', className)}>
      <b className="font-semibold text-text-primary">{formatNumber(papers)}</b> {k('papers', { count: papers })}
      {classes > 0 && (
        <>
          {' · '}
          <b className="font-semibold text-text-primary">{formatNumber(classes)}</b> {k('classes', { count: classes })}
        </>
      )}
      {' · '}
      {span}
    </p>
  )
}
