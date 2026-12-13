/**
 * MiniMonth — the compact BS month (#717 CK-03a, N1): the month and year,
 * ‹ › when it can move, and a `CalendarMonth` in its compact size without a
 * legend. `days` carries each date's classification; `markOf` turns it into
 * the shared key's mark (SET-A5), said in the day's accessible name.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { CalendarCell } from '@edforge/date-utils'
import { cn, focusRingInset } from '../../utils'
import { CalendarMonth, type CalendarDayMarks } from './CalendarMonth'
import { useCalendarKitText } from './kit'
import { MARK_LABELS, markOf, type CalendarDayInput } from './marks'

export interface MiniMonthProps {
  year: number
  month: number
  weekStartsOn?: number
  daysOff?: readonly number[]
  today?: string
  selected?: string | null
  marks?: Readonly<Record<string, CalendarDayMarks>>
  /** By AD day: the date's classification from the calendar-dates read. */
  days?: Readonly<Record<string, CalendarDayInput>>
  onSelect?: (day: string, cell: CalendarCell) => void
  onMonthChange?: (next: { year: number; month: number }) => void
  className?: string
}

function shift(year: number, month: number, by: number) {
  const index = year * 12 + month - 1 + by
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

export function MiniMonth({ year, month, onMonthChange, className, days, marks, ...rest }: MiniMonthProps) {
  const text = useCalendarKitText()
  const title = text.monthYear(year, month)
  const said = (kind: keyof typeof MARK_LABELS, name?: string) => {
    const words = text.t(MARK_LABELS[kind].key, MARK_LABELS[kind].en)
    return name ? text.t('marks.named', '{{mark}}: {{name}}', { mark: words, name }) : words
  }
  let allMarks = marks
  if (days) {
    const out: Record<string, CalendarDayMarks> = { ...marks }
    for (const [iso, input] of Object.entries(days)) {
      const { mark, dot } = markOf(input)
      const bell = input.bell && (input.bell.name ? text.t('marks.bell', '{{name}} bell set for this date', { name: input.bell.name }) : text.t('marks.bellUnnamed', 'A bell set for this date'))
      const label = [mark && said(mark, input.name), dot && said('event', input.eventName), bell].filter(Boolean).join(', ')
      out[iso] = { ...out[iso], mark, dot, ...(input.bell && { pinned: true }), ...(label && { label }) }
    }
    allMarks = out
  }
  const navButton = cn(
    'flex h-8 w-8 items-center justify-center rounded-full text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] phone:h-11 phone:w-11',
    focusRingInset,
  )
  return (
    <section aria-label={title} className={className}>
      <div className="mb-1 flex items-center justify-between gap-2 ps-1">
        <h2 className="m-0 min-w-0 truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
        {onMonthChange && (
          <div className="flex items-center">
            <button
              type="button"
              className={navButton}
              aria-label={text.t('previousMonth', 'Previous month')}
              onClick={() => onMonthChange(shift(year, month, -1))}
            >
              <ChevronLeft aria-hidden="true" className="h-4 w-4 rtl:rotate-180" />
            </button>
            <button
              type="button"
              className={navButton}
              aria-label={text.t('nextMonth', 'Next month')}
              onClick={() => onMonthChange(shift(year, month, 1))}
            >
              <ChevronRight aria-hidden="true" className="h-4 w-4 rtl:rotate-180" />
            </button>
          </div>
        )}
      </div>
      <CalendarMonth {...rest} marks={allMarks} year={year} month={month} size="compact" legend={false} label={title} onMonthChange={onMonthChange} />
    </section>
  )
}
