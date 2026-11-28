/**
 * The school year at a glance: one button per month of the school's
 * calendar, in order, with term bands, exams, holidays, events and today
 * marked in colour and in words. Below 720px it scrolls sideways and snaps
 * to months; wider, the months share the width.
 */

import { CalendarOff, PencilLine, Star } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { CalendarLegend } from './CalendarLegend'
import { INK_CLASSES, TERM_CLASSES, factsBetween, monthLabel, type Translate } from './calendar-model'
import { monthTitle, monthsBetween } from './months'
import type { CalendarMark, CalendarSystem, CalendarTerm } from './types'

export interface YearStripProps {
  start: string
  end: string
  calendar: CalendarSystem
  terms: CalendarTerm[]
  marks: CalendarMark[]
  today: string
  language: string
  selectedMonth?: string
  onSelectMonth?: (key: string) => void
  label?: string
  /** Hide the colour key under the strip (a page that shows its own). */
  hideLegend?: boolean
}

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

export function YearStrip({
  start,
  end,
  calendar,
  terms,
  marks,
  today,
  language,
  selectedMonth,
  onSelectMonth,
  label,
  hideLegend,
}: YearStripProps) {
  const { t: i18nT } = useTranslation('settings')
  const t: Translate = (key, options) => String(i18nT(key, options))
  const months = monthsBetween(start, end, calendar)
  const yearTerms = factsBetween(start, end, terms, []).terms

  return (
    <div className="flex flex-col gap-2">
      <ol
        aria-label={label ?? t('calendar.year.label')}
        data-testid="year-strip"
        className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-2 min-[720px]:snap-none min-[720px]:gap-1 min-[720px]:overflow-x-visible min-[720px]:pb-0"
      >
        {months.map((month, index) => {
          const title = monthTitle(month, calendar, language)
          const facts = factsBetween(month.firstDay, month.lastDay, terms, marks)
          const isToday = today >= month.firstDay && today <= month.lastDay
          const selected = selectedMonth === month.key
          const showYear = index === 0 || month.key.endsWith('-01')
          return (
            <li key={month.key} data-month={month.key} className="w-24 shrink-0 snap-start min-[720px]:w-auto min-[720px]:min-w-0 min-[720px]:flex-1">
              <button
                type="button"
                aria-label={monthLabel(`${title.name} ${title.year}`, month, terms, marks, today, language, t)}
                aria-pressed={selectedMonth !== undefined ? selected : undefined}
                aria-current={isToday ? 'date' : undefined}
                onClick={() => onSelectMonth?.(month.key)}
                className={cx(
                  'flex min-h-11 w-full flex-col gap-1 rounded-lg border p-1.5 text-left',
                  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[rgb(var(--border-focus))]',
                  selected
                    ? 'border-[rgb(var(--border-focus))] bg-[rgb(var(--background-primary))] ring-2 ring-[rgb(var(--border-focus))]'
                    : 'border-[rgb(var(--border-subtle))] bg-[rgb(var(--background-secondary))]',
                  isToday && !selected && 'border-[rgb(var(--crayon-teal))]',
                )}
              >
                <span aria-hidden="true" className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{title.name}</span>
                  <span className={cx('text-xs text-[rgb(var(--text-tertiary))]', !showYear && 'invisible')}>{title.year}</span>
                </span>
                <span aria-hidden="true" className="flex flex-col gap-0.5" data-testid="term-bands">
                  {facts.terms.length ? (
                    facts.terms.map((term) => <span key={term.id} className={cx('h-1.5 w-full rounded-full', TERM_CLASSES[term.color].band)} />)
                  ) : (
                    <span className="h-1.5 w-full rounded-full border border-dashed border-[rgb(var(--border-subtle))]" />
                  )}
                </span>
                <span aria-hidden="true" className="flex min-h-4 flex-wrap items-center gap-1 text-xs">
                  {isToday && (
                    <span className="rounded-full bg-[rgb(var(--crayon-teal))] px-1.5 font-medium text-[rgb(var(--text-on-accent))]">
                      {t('calendar.today')}
                    </span>
                  )}
                  {facts.exams.length > 0 && (
                    <PencilLine className={cx('h-3.5 w-3.5', INK_CLASSES[facts.exams[0].term.color])} />
                  )}
                  {facts.holidays.length > 0 && (
                    <span className="flex items-center gap-0.5 text-[rgb(var(--crayon-gold-ink))]">
                      <CalendarOff className="h-3.5 w-3.5" />
                      {localDigits(facts.holidays.length, language)}
                    </span>
                  )}
                  {facts.events.length > 0 && (
                    <span className="flex items-center gap-0.5 text-[rgb(var(--crayon-blue-ink))]">
                      <Star className="h-3.5 w-3.5" />
                      {localDigits(facts.events.length, language)}
                    </span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {!hideLegend && <CalendarLegend terms={yearTerms} />}
    </div>
  )
}
