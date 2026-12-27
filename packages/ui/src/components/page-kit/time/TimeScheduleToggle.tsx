/** Schedule as the list switch right after the views (ruling R-7, `.cal-ls`). */
import { List } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import { TIME_ICON_BUTTON } from './time-model'

export interface TimeScheduleToggleProps {
  on: boolean
  onToggle: () => void
  label?: string
  className?: string
}

export function TimeScheduleToggle({ on, onToggle, label = 'Schedule', className }: TimeScheduleToggleProps) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={onToggle}
      className={cn(TIME_ICON_BUTTON, on && 'bg-tint-soft text-tint-ink hover:bg-tint-soft', focusRing, className)}
    >
      <List aria-hidden="true" strokeWidth={1.75} className="h-5 w-5" />
    </button>
  )
}
