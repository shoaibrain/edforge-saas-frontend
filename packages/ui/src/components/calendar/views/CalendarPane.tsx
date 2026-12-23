import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../../utils'

export interface CalendarPaneProps extends HTMLAttributes<HTMLElement> {
  /** A column beside the view: the schedule's quick look (`QuickLookColumn`). */
  aside?: ReactNode
}

/** The card every calendar view sits on. It clips without becoming a scroll box, so a day heading can stick under the page's bars. */
export function CalendarPane({ aside, className, children, ...rest }: CalendarPaneProps) {
  return (
    <section {...rest} className={cn('relative overflow-clip rounded-[18px] border-[0.5px] border-separator bg-background-secondary phone:rounded-2xl', aside && 'flex items-stretch', className)}>
      {/* Always wrapped, so a column that opens doesn't rebuild the view and drop its focus. */}
      <div className={cn(aside && 'min-w-0 flex-1')}>{children}</div>
      {aside}
    </section>
  )
}
