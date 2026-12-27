import type { ReactNode } from 'react'

/** Tiles side by side at their own proportions, standing on one line. For what is at hand, about a dozen. */
export function Shelf({ children, scroll, label }: { children: ReactNode; scroll?: boolean; label?: string }) {
  return (
    <div className={`ed-shelf${scroll ? ' scroll' : ''}`} role="group" aria-label={label}>
      {children}
    </div>
  )
}

/** Rows, for the rest. */
export function List({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="ed-list" role="group" aria-label={label}>
      {children}
    </div>
  )
}
