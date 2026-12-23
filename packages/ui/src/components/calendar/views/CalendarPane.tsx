import type { HTMLAttributes } from 'react'
import { cn } from '../../../utils'

/** The card every calendar view sits on. It clips without becoming a scroll box, so a day heading can stick under the page's bars. */
export function CalendarPane({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section {...rest} className={cn('relative overflow-clip rounded-[18px] border-[0.5px] border-separator bg-background-secondary phone:rounded-2xl', className)} />
}
