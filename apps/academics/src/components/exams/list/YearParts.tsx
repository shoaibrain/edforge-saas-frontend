/**
 * Above and below the Exams table: the next exam with its lifecycle (leads),
 * and the earlier years, each led by its year, that open that year's exams.
 */
import { ChevronRight } from 'lucide-react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { cn, focusRingInset, useIsPhone } from '@edforge/ui'
import { daysUntil } from '../../../lib/exams/exam-list'
import { useAcademicsI18n } from '../../../lib/i18n'
import { ExamSteps } from './parts'

export function NextExam({ exam, today, onOpen }: { exam: ExamResponseDto; today: string; onOpen: () => void }) {
  const { t, formatNumber } = useAcademicsI18n()
  const phone = useIsPhone()
  const days = daysUntil(exam.startDate, today)
  const head = days === 0 ? t('examModule.list.next.today', { name: exam.examName }) : t('examModule.list.next.in', { name: exam.examName, count: days, value: formatNumber(days) })
  return (
    // The frame's line under the strip ("27 of 31 papers have a setter…") waits for setter counts on the exam list read (PR #1340).
    <section aria-labelledby="next-exam" className="relative flex flex-col gap-2 rounded-2xl bg-background-secondary p-5 shadow-raised dark:shadow-none dark:ring-[0.5px] dark:ring-separator">
      <p className="m-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{t('examModule.list.next.label')}</p>
      <h2 id="next-exam" className="ef-display m-0 mb-0.5 mt-1 text-phone-title3 leading-7 text-text-primary">
        {head}
      </h2>
      {/* The whole card opens the exam; the title stays a heading in the display face (T-1: never inside a control). */}
      <button type="button" aria-labelledby="next-exam" onClick={onOpen} className={cn('absolute inset-0 rounded-2xl', focusRingInset)} />
      <ExamSteps status={exam.status} compact={phone} />
    </section>
  )
}

export interface EarlierYear {
  id: string
  label: string
  /** Exams in that year, once read. */
  count?: number
  allPublished?: boolean
}

export function EarlierYears({ years, onOpen }: { years: readonly EarlierYear[]; onOpen: (id: string) => void }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.list.year.${key}`, o)
  return (
    <section aria-labelledby="earlier-years" className="mt-4 flex flex-col gap-2">
      <h2 id="earlier-years" className="m-0 px-1 text-lg font-semibold leading-6 text-text-primary">
        {k('earlier')}
      </h2>
      <ul className="m-0 list-none overflow-hidden rounded-xl bg-background-secondary p-0">
        {years.map((y) => (
          <li key={y.id} className="border-b-[0.5px] border-separator last:border-b-0">
            <button
              type="button"
              onClick={() => onOpen(y.id)}
              className={cn('flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-start hover:bg-background-tertiary/50', focusRingInset)}
            >
              <span aria-hidden="true" className="w-14 flex-none text-lg font-bold tabular-nums text-text-primary">
                {y.label}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-phone-subhead font-semibold leading-5 text-text-primary">{k('name', { year: y.label })}</span>
                {y.count !== undefined && (
                  <span className="block text-phone-footnote leading-4.5 text-text-secondary">
                    {[k('count', { count: y.count, value: formatNumber(y.count) }), y.allPublished && y.count > 0 ? k('allPublished') : ''].filter(Boolean).join(' · ')}
                  </span>
                )}
              </span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 flex-none text-text-tertiary" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
