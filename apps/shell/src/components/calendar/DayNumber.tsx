/**
 * The day marks (CL-7, C-3). One "today" mark: a filled tint circle with the
 * on-tint numeral. The picked day: tint-soft with a 1.5px tint-ink ring. A day
 * off keeps a quieter numeral. Week, Day, Month and Schedule draw the same two.
 */
import type { ReactNode } from 'react'
import { cn } from '@edforge/ui'

export interface DayNumberProps {
  children: ReactNode
  today?: boolean
  picked?: boolean
  off?: boolean
  className?: string
}

export function DayNumber({ children, today, picked, off, className }: DayNumberProps) {
  return (
    <span
      data-today={today ? '' : undefined}
      data-picked={picked && !today ? '' : undefined}
      className={cn(
        'inline-flex h-[30px] min-w-[30px] items-center justify-center rounded-full px-1 text-xl font-semibold tabular-nums leading-6',
        today
          ? 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]'
          : picked
            ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))] shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]'
            : off
              ? 'text-[rgb(var(--text-tertiary))]'
              : 'text-[rgb(var(--text-primary))]',
        className,
      )}
    >
      {children}
    </span>
  )
}
