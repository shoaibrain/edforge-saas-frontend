/**
 * CalendarToolbar — Today, ‹ ›, the title and the view switcher (#717 CK-03a,
 * N1). For a BS month the title is "Mangsir 2083" and the line under it
 * "Nov 16 – Dec 15, 2026 · Term 3 · 25 school days", with the month's length
 * when it is not 30 or 31 days ("Dec 17, 2027 – Jan 14, 2028 · 29 days",
 * §10.2); `title`/`subtitle` override them for other views. Search goes in
 * the `search` slot. The page announces changes in its own live region.
 *
 * Two rows (Round 4 C-09): the title and its line at their own width, with
 * search beside them; then Calendars, Today, ‹ › and the view switcher, which
 * wrap rather than squeeze the title. Nothing in the toolbar truncates.
 */
import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { SegmentedControl } from '../Tabs'
import { useCalendarKitText, useSchoolMonths, type CalendarView } from './kit'
import { useCalendarPanelTrigger } from './panel-context'

export interface CalendarToolbarProps {
  /** The BS month shown; builds the default title and AD range. */
  month?: { year: number; month: number }
  /** The term the period falls in: "Term 3". */
  term?: string
  /** School days in the period, from the ledger. */
  schoolDays?: number
  title?: ReactNode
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

// The toolbar's buttons keep their drawn size; on touch an unseen area around them takes taps
// out to 44px.
export const CONTROL_HIT =
  "relative touch:after:absolute touch:after:left-1/2 touch:after:top-1/2 touch:after:size-full touch:after:min-h-11 touch:after:min-w-11 touch:after:-translate-x-1/2 touch:after:-translate-y-1/2 touch:after:content-['']"
// Previous and next stand side by side, so each one's area grows away from the other.
const PREVIOUS_HIT =
  "relative touch:after:absolute touch:after:-inset-y-0.5 touch:after:-start-1 touch:after:end-0 touch:after:content-['']"
const NEXT_HIT =
  "relative touch:after:absolute touch:after:-inset-y-0.5 touch:after:start-0 touch:after:-end-1 touch:after:content-['']"

export function CalendarToolbar({
  month,
  term,
  schoolDays,
  title,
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
  const cal = useSchoolMonths()
  const heading = title ?? (month ? text.monthYear(month.year, month.month) : null)
  // Only a Bikram Sambat month's length is news (29 to 32 days); a Gregorian February is not.
  const length = month && cal.system === 'bikram_sambat' ? cal.days(month.year, month.month) : 30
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
    <div role="toolbar" aria-label={typeof heading === 'string' ? heading : undefined} className={cn('flex flex-col gap-3', className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          {heading && <h1 className="title-1 m-0 text-[rgb(var(--text-primary))]">{heading}</h1>}
          {line && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{line}</p>}
        </div>
        {search}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {trigger}
        {leading}
        <button
          type="button"
          onClick={onToday}
          className={cn(
            'h-10 rounded-lg border border-[rgb(var(--border-primary))] px-4 text-base font-medium text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]',
            CONTROL_HIT,
            focusRingInset,
          )}
        >
          {text.t('today', 'Today')}
        </button>
        <div className="flex items-center">
          <button type="button" onClick={onPrevious} aria-label={text.t('previous', 'Previous')} className={cn(navButton, PREVIOUS_HIT)}>
            <ChevronLeft aria-hidden="true" className="h-5 w-5 rtl:rotate-180" />
          </button>
          <button type="button" onClick={onNext} aria-label={text.t('next', 'Next')} className={cn(navButton, NEXT_HIT)}>
            <ChevronRight aria-hidden="true" className="h-5 w-5 rtl:rotate-180" />
          </button>
        </div>
        <SegmentedControl
          className="ms-auto"
          aria-label={text.t('views.label', 'View')}
          tabs={views.map((v) => ({ id: v, label: text.view(v) }))}
          value={view}
          onChange={(v) => onViewChange(v as CalendarView)}
        />
      </div>
    </div>
  )
}
