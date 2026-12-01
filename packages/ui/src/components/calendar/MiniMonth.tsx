/**
 * MiniMonth — the sidebar's compact BS month (#717 CK-03a, N1): the month and
 * year, ‹ ›, and a `CalendarMonth` in its compact size without a legend.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { CalendarCell } from '@edforge/date-utils'
import { cn, focusRingInset } from '../../utils'
import { CalendarMonth, type CalendarDayMarks } from './CalendarMonth'
import { useCalendarKitText } from './kit'

export interface MiniMonthProps {
  year: number
  month: number
  weekStartsOn?: number
  daysOff?: readonly number[]
  today?: string
  selected?: string | null
  marks?: Readonly<Record<string, CalendarDayMarks>>
  onSelect?: (day: string, cell: CalendarCell) => void
  onMonthChange: (next: { year: number; month: number }) => void
  className?: string
}

function shift(year: number, month: number, by: number) {
  const index = year * 12 + month - 1 + by
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

export function MiniMonth({ year, month, onMonthChange, className, ...rest }: MiniMonthProps) {
  const text = useCalendarKitText()
  const title = text.monthYear(year, month)
  const navButton = cn(
    'flex h-8 w-8 items-center justify-center rounded-full text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] phone:h-11 phone:w-11',
    focusRingInset,
  )
  return (
    <section aria-label={title} className={className}>
      <div className="mb-1 flex items-center justify-between gap-2 ps-1">
        <h2 className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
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
      </div>
      <CalendarMonth {...rest} year={year} month={month} size="compact" legend={false} label={title} onMonthChange={onMonthChange} />
    </section>
  )
}
