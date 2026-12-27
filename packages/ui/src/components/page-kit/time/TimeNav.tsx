/**
 * Previous, Today and next (`.cal-nav`). The labels name the step the view
 * moves by, so a screen reader hears "Previous week" on Week.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import { TIME_ICON_BUTTON as ICON_BUTTON, TIME_NAV_LABELS, type TimeNavLabels, type TimeView } from './time-model'

export interface TimeNavProps {
  view: TimeView
  onPrevious: () => void
  onToday: () => void
  onNext: () => void
  labels?: TimeNavLabels
  className?: string
}

export function TimeNav({ view, onPrevious, onToday, onNext, labels = TIME_NAV_LABELS, className }: TimeNavProps) {
  const unit = labels.unit(view)
  return (
    <div className={cn('flex items-center gap-0.5', className)}>
      <button type="button" aria-label={labels.previous(unit)} onClick={onPrevious} className={cn(ICON_BUTTON, focusRing)}>
        <ChevronLeft aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
      </button>
      <button
        type="button"
        title={`${labels.today} · T`}
        aria-keyshortcuts="T"
        onClick={onToday}
        className={cn('h-9 cursor-pointer rounded-full border-0 bg-background-tertiary px-3.5 text-sm font-semibold leading-5 text-text-primary', focusRing)}
      >
        {labels.today}
      </button>
      <button type="button" aria-label={labels.next(unit)} onClick={onNext} className={cn(ICON_BUTTON, focusRing)}>
        <ChevronRight aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
      </button>
    </div>
  )
}
