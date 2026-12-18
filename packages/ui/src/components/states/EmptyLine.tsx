/**
 * The one-line empty (R-19): a list with nothing in the current filter, or a
 * card with nothing waiting, says so in one line of `text-secondary`. No
 * circle, no colour. Inside a list it replaces the rows and the toolbar stays,
 * so the filter can be cleared from here ("No students match Grade 9 and
 * Late. Clear filters").
 */
import type { ReactNode } from 'react'
import { cn, focusRing } from '../../utils'

export interface EmptyLineProps {
  children: ReactNode
  /** One step that undoes the cause, e.g. Clear filters. */
  action?: { label: ReactNode; onClick: () => void }
  className?: string
}

export function EmptyLine({ children, action, className }: EmptyLineProps) {
  return (
    <p role="status" className={cn('m-0 px-4 py-4 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]', className)}>
      {children}
      {action ? (
        <>
          {' '}
          <button
            type="button"
            onClick={action.onClick}
            className={cn('rounded-[var(--radius-xs)] font-semibold text-[rgb(var(--tint))] hover:text-[rgb(var(--tint-ink))]', focusRing)}
          >
            {action.label}
          </button>
        </>
      ) : null}
    </p>
  )
}
