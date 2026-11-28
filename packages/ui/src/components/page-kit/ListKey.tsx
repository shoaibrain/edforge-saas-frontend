/**
 * The key line under a list toolbar (canvas `fx-key`): what a bar, a red note
 * or a chip means, and "Dates in BS, AD beneath" at the end on BS schools.
 */
import type { ReactNode } from 'react'
import { cn } from '../../utils'

export function ListKey({ items, end, className }: { items: readonly ReactNode[]; end?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[rgb(var(--text-tertiary))]', className)}>
      {items.map((item, i) => (
        <span key={i} className="inline-flex items-center gap-2">
          {item}
        </span>
      ))}
      {end && <span className="ml-auto">{end}</span>}
    </div>
  )
}

/** A key's bold uppercase term ("MARKS", "LATE"). */
export function ListKeyTerm({ children }: { children: ReactNode }) {
  return <b className="font-bold uppercase tracking-wide">{children}</b>
}
