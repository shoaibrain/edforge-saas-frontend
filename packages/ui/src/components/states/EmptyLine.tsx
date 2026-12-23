/**
 * The one-line empty (R-19), the kit's `.oneline`: a list with nothing in the
 * current filter, or a card with nothing waiting, says so in one line of
 * `text-secondary`. No circle, no colour. Inside a list it replaces the rows
 * and the toolbar stays, so the filter can be cleared from here ("No staff
 * match “Residence”. Try a name, or clear the search.").
 */
import type { ReactNode } from 'react'
import { cn } from '../../utils'

export interface EmptyLineProps {
  children: ReactNode
  /** One step that undoes the cause, e.g. clear the search, drawn as the kit's text link. */
  action?: { label: ReactNode; onClick: () => void }
  className?: string
}

export function EmptyLine({ children, action, className }: EmptyLineProps) {
  return (
    <p role="status" className={cn('ef-oneline', className)}>
      {children}
      {action ? (
        <>
          {' '}
          <button
            type="button"
            onClick={action.onClick}
            className="ef-tlink"
          >
            {action.label}
          </button>
        </>
      ) : null}
    </p>
  )
}
