/**
 * CalendarToolbar — Today, ‹ ›, the title and the view switcher (#717 CK-03a,
 * N1). For a BS month the title is "Mangsir 2083" and the line under it
 * "Nov 16 – Dec 15, 2026 · Term 3 · 25 school days", with the month's length
 * when it is not 30 or 31 days ("Dec 17, 2027 – Jan 14, 2028 · 29 days",
 * §10.2); `title`/`subtitle` override them for other views. Search goes in
 * the `search` slot. The page announces changes in its own live region.
 *
 * One row (FS-20): the title and its line on the left; search, Calendars, ‹ Today ›
 * and the view switcher on the right. They wrap under the title rather than
 * squeeze it. Nothing in the toolbar truncates.
 */
import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { SegmentedControl } from '../Tabs'
import { getDaysInBSMonth } from '@edforge/date-utils'
import { useCalendarKitText, type CalendarView } from './kit'
import { useCalendarPanelTrigger } from './panel-context'

export interface CalendarToolbarProps {
  /** The BS month shown; builds the default title and AD range. */
  month?: { year: number; month: number }
  /** The term the period falls in: "Term 3". */
  term?: string
  /** School days in the period, from the ledger. */
  schoolDays?: number
  title?: ReactNode
  /** A line between the title and the subtitle: the school, when the person has several. */
  school?: ReactNode
  subtitle?: ReactNode
  onToday: () => void
  onPrevious: () => void
  onNext: () => void
  view: CalendarView
  /** @default all five */
  views?: readonly CalendarView[]
  onViewChange: (view: CalendarView) => void
  search?: ReactNode
  /** Before Today, e.g. the sidebar toggle. */
  leading?: ReactNode
  className?: string
}

const ALL_VIEWS: readonly CalendarView[] = ['day', 'week', 'month', 'year', 'schedule']

export function CalendarToolbar({
  month,
  term,
  schoolDays,
  title,
  school,
  subtitle,
  onToday,
  onPrevious,
  onNext,
  view,
  views = ALL_VIEWS,
  onViewChange,
  search,
  leading,
  className,
}: CalendarToolbarProps) {
  const text = useCalendarKitText()
  const heading = title ?? (month ? text.monthYear(month.year, month.month) : null)
  const length = month ? getDaysInBSMonth(month.year, month.month) : 0
  const line =
    subtitle ??
    [
      month && text.adRange(month.year, month.month),
      month && length !== 30 && length !== 31 && text.monthLength(length),
      term,
      schoolDays != null && text.schoolDays(schoolDays),
    ]
      .filter(Boolean)
      .join(' · ')
  const navButton = cn(
    'flex h-10 w-10 items-center justify-center rounded-full text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]',
    focusRingInset,
  )
  const trigger = useCalendarPanelTrigger()
  return (
    <div role="toolbar" aria-label={typeof heading === 'string' ? heading : undefined} className={cn('flex flex-wrap items-end justify-between gap-x-4 gap-y-3', className)}>
      <div className="min-w-56 flex-1">
        {heading && <h1 className="title-1 m-0 text-[rgb(var(--text-primary))]">{heading}</h1>}
        {school}
        {line && <div className="text-sm text-[rgb(var(--text-secondary))]">{line}</div>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-2">
        {search}
        {trigger}
        {leading}
        <div className="flex items-center">
          <button type="button" onClick={onPrevious} aria-label={text.t('previous', 'Previous')} className={navButton}>
            <ChevronLeft aria-hidden="true" className="h-5 w-5 rtl:rotate-180" />
          </button>
          <button
            type="button"
            onClick={onToday}
            className={cn(
              'h-10 rounded-full bg-[rgb(var(--background-tertiary))] px-4 text-base font-medium text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary)/0.7)]',
              focusRingInset,
            )}
          >
            {text.t('today', 'Today')}
          </button>
          <button type="button" onClick={onNext} aria-label={text.t('next', 'Next')} className={navButton}>
            <ChevronRight aria-hidden="true" className="h-5 w-5 rtl:rotate-180" />
          </button>
        </div>
        <SegmentedControl
          aria-label={text.t('views.label', 'View')}
          tabs={views.map((v) => ({ id: v, label: text.view(v) }))}
          value={view}
          onChange={(v) => onViewChange(v as CalendarView)}
        />
      </div>
    </div>
  )
}
