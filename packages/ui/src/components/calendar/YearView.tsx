/**
 * YearView — twelve BS months (#717 CK-03c, CA-04; boards N3, N11). Each card
 * names the month and its AD months, the term and school days when the page
 * has them, and its length and starting weekday, bold when the length is
 * unusual (29 or 32 days, §10.2). The grid marks closed days, exam days and
 * today. Data comes in props only; the month name opens that month.
 */
import type { ReactNode } from 'react'
import { adMonthShort, useDualDates } from '@edforge/date-utils'
import { cn, focusRingInset } from '../../utils'
import { PROVISIONAL_CLASSES, useCalendarKitText, useSchoolMonths } from './kit'

export interface YearDayMarks {
  closed?: boolean
  exam?: boolean
  provisional?: boolean
}

export interface YearMonthInfo {
  /** The term that holds most of the month: "Term 3". */
  term?: string
  /** The term today falls in: drawn solid. */
  currentTerm?: boolean
  /** School days in the month, from the ledger. */
  schoolDays?: number
}

export interface YearViewProps {
  /** BS year. */
  year: number
  weekStartsOn?: number
  /** AD day. */
  today?: string
  /** By AD day. */
  marks?: Readonly<Record<string, YearDayMarks>>
  /** By BS month, 1–12. */
  months?: Readonly<Partial<Record<number, YearMonthInfo>>>
  /** The year's figures above the cards: "274 school days · 104 to go". */
  summary?: ReactNode
  onSelectMonth?: (month: number) => void
  className?: string
}

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]

export function YearView({ year, weekStartsOn = 0, today, marks, months, summary, onSelectMonth, className }: YearViewProps) {
  const text = useCalendarKitText()
  const cal = useSchoolMonths()
  const nepali = cal.system === 'bikram_sambat'
  const dual = useDualDates() && nepali
  const small = text.ne ? 'text-[0.8125rem]' : 'text-xs'
  const anyProvisional = !!marks && Object.values(marks).some((m) => m.provisional)
  const legend = (fill: string, label: string) => (
    <li className="flex items-center gap-1.5">
      <span aria-hidden="true" className={cn('h-3.5 w-3.5 rounded', fill)} />
      {label}
    </li>
  )

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        {summary ?? <span />}
        <ul className="m-0 flex list-none flex-wrap items-center gap-x-4 gap-y-1 p-0 text-sm text-[rgb(var(--text-secondary))]">
          {legend('bg-[rgb(var(--cal-closed-fill))]', text.t('year.closed', 'Closed'))}
          {legend('bg-[rgb(var(--cal-exam-soft))]', text.t('year.examDays', 'Exam days'))}
          {legend('rounded-full bg-[rgb(var(--cal-today))]', text.t('today', 'Today'))}
          {anyProvisional && legend(PROVISIONAL_CLASSES, text.provisional())}
        </ul>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4">
        {MONTHS.map((month) => {
          const weeks = cal.matrix(year, month, weekStartsOn)
          const range = cal.range(year, month)
          const length = cal.days(year, month)
          const unusual = nepali && length !== 30 && length !== 31
          const first = weeks.flat().find((c) => c.inMonth)
          const info = months?.[month]
          const name = text.monthYear(year, month)
          const inMonth = weeks.flat().filter((c) => c.inMonth)
          const closed = inMonth.filter((c) => marks?.[c.ad]?.closed).length
          const exams = inMonth.filter((c) => marks?.[c.ad]?.exam).length
          return (
            <section key={month} aria-label={name} data-month={month} className="flex flex-col gap-2 rounded-2xl bg-[rgb(var(--background-secondary))] p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="m-0 text-lg font-semibold">
                  <button
                    type="button"
                    onClick={() => onSelectMonth?.(month)}
                    disabled={!onSelectMonth}
                    aria-label={name}
                    className={cn('min-h-11 rounded-md text-start text-[rgb(var(--text-primary))]', focusRingInset)}
                  >
                    {text.month(month)}
                  </button>
                </h2>
                {dual && range && (
                  <span className="text-sm text-[rgb(var(--text-secondary))]">
                    {`${adMonthShort(Number(range.start.slice(5, 7)), text.lang)}–${adMonthShort(Number(range.end.slice(5, 7)), text.lang)}`}
                  </span>
                )}
              </div>
              {(info?.term || info?.schoolDays != null) && (
                <div className="flex items-center justify-between gap-2 text-sm">
                  {info?.term ? (
                    <span
                      className={cn(
                        'rounded-md px-1.5 font-medium',
                        info.currentTerm
                          ? 'bg-[rgb(var(--text-primary))] text-[rgb(var(--background-primary))]'
                          : 'bg-[rgb(var(--cal-track))] text-[rgb(var(--text-primary))]',
                      )}
                    >
                      {info.term}
                    </span>
                  ) : (
                    <span />
                  )}
                  {info?.schoolDays != null && <span className="text-[rgb(var(--text-secondary))]">{text.schoolDays(info.schoolDays)}</span>}
                </div>
              )}
              <p
                data-length={length}
                className={cn('m-0 text-sm', unusual ? 'font-bold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]')}
              >
                {text.t('year.lengthStarts', '{{length}} · starts {{weekday}}', {
                  length: text.monthLength(length),
                  weekday: first ? text.weekday(first.weekday) : '',
                })}
              </p>
              {(closed > 0 || exams > 0) && (
                <p className="sr-only">
                  {[closed > 0 && text.t('year.closedCount', '{{n}} days closed', { count: closed, n: text.n(closed) }), exams > 0 && text.t('year.examCount', '{{n}} exam days', { count: exams, n: text.n(exams) })]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              )}
              <div aria-hidden="true" className="grid grid-cols-7 gap-y-0.5 text-center">
                {weeks[0]?.map((c) => (
                  <span key={c.weekday} className={cn('font-medium text-[rgb(var(--text-secondary))]', small)}>
                    {text.weekday(c.weekday, 'narrow')}
                  </span>
                ))}
                {weeks.flat().map((c) => {
                  if (!c.inMonth) return <span key={c.ad} />
                  const m = marks?.[c.ad]
                  const isToday = c.ad === today
                  return (
                    <span
                      key={c.ad}
                      data-day={c.ad}
                      data-closed={m?.closed ? '' : undefined}
                      data-exam={m?.exam ? '' : undefined}
                      className={cn(
                        'mx-px flex h-7 items-center justify-center rounded-md text-sm tabular-nums',
                        isToday
                          ? 'rounded-full bg-[rgb(var(--cal-today))] font-semibold text-[rgb(var(--cal-on-today))]'
                          : m?.exam
                            ? 'bg-[rgb(var(--cal-exam-soft))] font-semibold text-[rgb(var(--cal-exam-ink))]'
                            : m?.closed
                              ? 'bg-[rgb(var(--cal-closed-fill))] text-[rgb(var(--cal-closed-text))]'
                              : 'text-[rgb(var(--text-primary))]',
                        m?.provisional && PROVISIONAL_CLASSES,
                      )}
                    >
                      {text.n(c.bs.day)}
                    </span>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
