/** A line of facts (canvas `gc-facts`): "**5** credit hours · **6** periods a week · …". */
import type { ReactNode } from 'react'
import { cn } from '../../utils'

export function FactsLine({ items, label, className }: { items: ReadonlyArray<{ value?: ReactNode; label: ReactNode }>; label: string; className?: string }) {
  return (
    <ul aria-label={label} className={cn('flex flex-wrap gap-x-5 gap-y-2 text-sm text-[rgb(var(--text-secondary))]', className)}>
      {items.map((f, i) => (
        <li key={i}>
          {f.value !== undefined && <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{f.value}</b>} {f.label}
        </li>
      ))}
    </ul>
  )
}
