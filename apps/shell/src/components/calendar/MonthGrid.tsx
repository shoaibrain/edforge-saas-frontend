/**
 * One month of the school's calendar as seven equal columns. Every day is a
 * button with its full date and what is on it read aloud; tapping (or Enter /
 * Space) opens a details row under that day's week. Arrow keys move between
 * days, Escape closes the details. Nothing depends on hover.
 */

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { CalendarOff, ChevronLeft, ChevronRight, PencilLine, Star, X } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDateRange } from '@edforge/date-utils'
import { CalendarLegend } from './CalendarLegend'
import {
  INK_CLASSES,
  TERM_CLASSES,
  dayDate,
  dayFacts,
  dayLabel,
  dayNumbers,
  examName,
  factsBetween,
  weekdayHeaders,
  type DayFacts,
  type Translate,
} from './calendar-model'
import { daysOf, monthTitle, weekdayIndex } from './months'
import type { CalendarMark, CalendarMonth, CalendarSystem, CalendarTerm } from './types'

export interface MonthGridProps {
  month: CalendarMonth
  calendar: CalendarSystem
  weekStartsOn: 'sunday' | 'monday'
  terms: CalendarTerm[]
  marks: CalendarMark[]
  today: string
  language: string
  onPrev?: () => void
  onNext?: () => void
  footer?: ReactNode
  /** Hide the colour key under the grid (a page that shows its own). */
  hideLegend?: boolean
}

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

const ARROW_STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

export function MonthGrid({
  month,
  calendar,
  weekStartsOn,
  terms,
  marks,
  today,
  language,
  onPrev,
  onNext,
  footer,
  hideLegend,
}: MonthGridProps) {
  const { t: i18nT } = useTranslation('settings')
  const t: Translate = (key, options) => String(i18nT(key, options))
  const baseId = useId()
  const gridRef = useRef<HTMLDivElement>(null)
  // The selected day belongs to the month it was picked in; a new month starts closed.
  const [selection, setSelection] = useState<{ monthKey: string; day: string } | null>(null)
  const selected = selection?.monthKey === month.key ? selection.day : null

  const title = monthTitle(month, calendar, language)
  const titleText = `${title.name} ${title.year}`
  const adRange =
    calendar === 'bikram_sambat' && month.key.slice(0, 4) !== month.firstDay.slice(0, 4)
      ? formatSchoolDateRange(month.firstDay, month.lastDay, 'monthDay', { calendar: 'gregorian', language })
      : null
  const monthTerms = factsBetween(month.firstDay, month.lastDay, terms, []).terms

  const days = daysOf(month)
  const first = weekStartsOn === 'monday' ? 1 : 0
  const leading = (weekdayIndex(month.firstDay) - first + 7) % 7
  const cells: (string | null)[] = [...Array<null>(leading).fill(null), ...days]
  while (cells.length % 7) cells.push(null)
  const weeks: (string | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))

  const headers = weekdayHeaders(weekStartsOn, language)
  const titleId = `${baseId}-title`
  const detailsId = `${baseId}-details`

  const focusDay = (day: string) => {
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${day}"]`)?.focus()
  }

  const toggle = (day: string) => {
    setSelection(selected === day ? null : { monthKey: month.key, day })
  }

  const onDayKeyDown = (event: KeyboardEvent<HTMLButtonElement>, day: string) => {
    if (event.key === 'Escape' && selected) {
      event.preventDefault()
      setSelection(null)
      focusDay(selected)
      return
    }
    const step = ARROW_STEP[event.key]
    if (step === undefined) return
    const index = days.indexOf(day) + step
    if (index < 0 || index >= days.length) return
    event.preventDefault()
    focusDay(days[index])
  }

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        {onPrev && (
          <button
            type="button"
            onClick={onPrev}
            aria-label={t('calendar.prevMonth')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[rgb(var(--border-subtle))] text-[rgb(var(--text-secondary))] focus-visible:outline-2 focus-visible:outline-[rgb(var(--border-focus))]"
          >
            <ChevronLeft aria-hidden="true" className="h-5 w-5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h3 id={titleId} className="text-base font-semibold text-[rgb(var(--text-primary))]">
            {titleText}
          </h3>
          {adRange && <p className="text-xs text-[rgb(var(--text-tertiary))]">{adRange}</p>}
        </div>
        {onNext && (
          <button
            type="button"
            onClick={onNext}
            aria-label={t('calendar.nextMonth')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[rgb(var(--border-subtle))] text-[rgb(var(--text-secondary))] focus-visible:outline-2 focus-visible:outline-[rgb(var(--border-focus))]"
          >
            <ChevronRight aria-hidden="true" className="h-5 w-5" />
          </button>
        )}
      </div>

      {monthTerms.length > 0 && (
        <ul aria-label={t('calendar.month.terms')} className="flex flex-wrap gap-1.5">
          {monthTerms.map((term) => (
            <li key={term.id} className={cx('rounded-full px-2 py-0.5 text-xs font-medium', TERM_CLASSES[term.color].chip)}>
              {term.name}
            </li>
          ))}
        </ul>
      )}

      <div ref={gridRef} role="group" aria-label={t('calendar.month.gridLabel', { month: titleText })} className="flex flex-col gap-1">
        <div className="grid grid-cols-7 gap-1" data-testid="weekday-headers">
          {headers.map((header) => (
            <div key={header.full} className="text-center text-xs font-medium text-[rgb(var(--text-tertiary))]">
              <abbr title={header.full} className="no-underline">
                {header.short}
              </abbr>
            </div>
          ))}
        </div>

        {weeks.map((week, w) => {
          const openHere = selected !== null && week.includes(selected)
          return (
            <div key={week.find(Boolean) ?? w} className="flex flex-col gap-1">
              <div className="grid grid-cols-7 gap-1" data-testid="week">
                {week.map((day, i) =>
                  day === null ? (
                    <div key={`blank-${i}`} aria-hidden="true" data-blank="true" />
                  ) : (
                    <DayButton
                      key={day}
                      facts={dayFacts(day, terms, marks, today)}
                      calendar={calendar}
                      language={language}
                      t={t}
                      selected={selected === day}
                      detailsId={detailsId}
                      onClick={() => toggle(day)}
                      onKeyDown={(event) => onDayKeyDown(event, day)}
                    />
                  ),
                )}
              </div>
              {openHere && selected && (
                <DayDetails
                  id={detailsId}
                  facts={dayFacts(selected, terms, marks, today)}
                  calendar={calendar}
                  language={language}
                  t={t}
                  onClose={() => {
                    const day = selected
                    setSelection(null)
                    focusDay(day)
                  }}
                />
              )}
            </div>
          )
        })}
      </div>

      {!hideLegend && <CalendarLegend terms={monthTerms} />}
      {footer}
    </section>
  )
}

interface DayButtonProps {
  facts: DayFacts
  calendar: CalendarSystem
  language: string
  t: Translate
  selected: boolean
  detailsId: string
  onClick: () => void
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
}

function DayButton({ facts, calendar, language, t, selected, detailsId, onClick, onKeyDown }: DayButtonProps) {
  const numbers = dayNumbers(facts.day, calendar, language)
  const holiday = facts.holidays.length > 0
  const term = facts.terms[0]
  return (
    <button
      type="button"
      data-day={facts.day}
      aria-label={dayLabel(facts, calendar, language, t)}
      aria-expanded={selected}
      aria-controls={selected ? detailsId : undefined}
      aria-current={facts.isToday ? 'date' : undefined}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={cx(
        'relative flex min-h-11 w-full min-w-0 flex-col justify-between rounded-lg border px-1 pt-0.5 pb-1.5 text-left sm:min-h-14',
        'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[rgb(var(--border-focus))]',
        holiday
          ? 'border-[rgb(var(--crayon-gold))] bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]'
          : 'border-[rgb(var(--border-subtle))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))]',
        selected && 'ring-2 ring-[rgb(var(--border-focus))]',
      )}
    >
      <span aria-hidden="true" className="flex w-full items-start justify-between gap-0.5">
        <span
          className={cx(
            'flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm font-semibold',
            facts.isToday && 'bg-[rgb(var(--crayon-teal))] text-[rgb(var(--text-on-accent))]',
          )}
        >
          {numbers.primary}
        </span>
        {numbers.secondary && (
          <span className="truncate text-xs text-[rgb(var(--text-tertiary))]">{numbers.secondary}</span>
        )}
      </span>
      <span aria-hidden="true" className="flex items-center gap-0.5">
        {holiday && <CalendarOff className="h-3 w-3 text-[rgb(var(--crayon-gold-ink))]" />}
        {facts.events.length > 0 && <Star className="h-3 w-3 text-[rgb(var(--crayon-blue-ink))]" />}
        {facts.exams.length > 0 && <PencilLine className={cx('h-3 w-3', INK_CLASSES[facts.exams[0].term.color])} />}
      </span>
      {term && (
        <span aria-hidden="true" className={cx('absolute inset-x-1 bottom-0.5 h-1 rounded-full', TERM_CLASSES[term.color].band)} />
      )}
    </button>
  )
}

interface DayDetailsProps {
  id: string
  facts: DayFacts
  calendar: CalendarSystem
  language: string
  t: Translate
  onClose: () => void
}

function DayDetails({ id, facts, calendar, language, t, onClose }: DayDetailsProps) {
  const date = dayDate(facts.day, calendar, language, t)
  const empty = !facts.isToday && !facts.holidays.length && !facts.events.length && !facts.exams.length
  return (
    <div
      id={id}
      role="region"
      aria-label={t('calendar.details.label', { date })}
      className="flex items-start gap-2 rounded-lg border border-[rgb(var(--border-subtle))] bg-[rgb(var(--background-primary))] p-3"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[rgb(var(--text-primary))]">{date}</p>
        <ul className="mt-1 flex flex-col gap-1 text-sm text-[rgb(var(--text-secondary))]">
          {facts.isToday && (
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full bg-[rgb(var(--crayon-teal))]" />
              {t('calendar.today')}
            </li>
          )}
          {facts.holidays.map((mark) => (
            <li key={mark.id} className="flex items-center gap-2 text-[rgb(var(--crayon-gold-ink))]">
              <CalendarOff aria-hidden="true" className="h-4 w-4 shrink-0" />
              {t('calendar.holiday', { name: mark.name })}
            </li>
          ))}
          {facts.events.map((mark) => (
            <li key={mark.id} className="flex items-center gap-2 text-[rgb(var(--crayon-blue-ink))]">
              <Star aria-hidden="true" className="h-4 w-4 shrink-0" />
              {t('calendar.event', { name: mark.name })}
            </li>
          ))}
          {facts.exams.map((exam, i) => (
            <li key={`${exam.term.id}-${i}`} className={cx('flex items-center gap-2', INK_CLASSES[exam.term.color])}>
              <PencilLine aria-hidden="true" className="h-4 w-4 shrink-0" />
              {t('calendar.exam', { name: examName(exam, t) })}
            </li>
          ))}
          {facts.terms.map((term) => (
            <li key={term.id} className="flex items-center gap-2">
              <span aria-hidden="true" className={cx('h-2 w-4 shrink-0 rounded-full', TERM_CLASSES[term.color].band)} />
              {term.name}
            </li>
          ))}
          {facts.terms.length === 0 && <li>{t('calendar.details.noTerm')}</li>}
          {empty && <li>{t('calendar.details.nothing')}</li>}
        </ul>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('calendar.details.close')}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--text-secondary))] focus-visible:outline-2 focus-visible:outline-[rgb(var(--border-focus))]"
      >
        <X aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  )
}
