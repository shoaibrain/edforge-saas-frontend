import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { cn } from '../../utils'

export interface ChangeRow {
  field: string
  label: string
  before: ReactNode
  after: ReactNode
}

export interface ChangeDiffProps {
  rows: ChangeRow[]
  /** Shown when nothing has changed yet. */
  emptyLabel: string
  /** Screen-reader words around the old and new values. */
  wasLabel?: string
  nowLabel?: string
  className?: string
}

/** ChangeDiff — each changed field on an edit page, old value struck through, new value bold. */
export function ChangeDiff({ rows, emptyLabel, wasLabel = 'was', nowLabel = 'now', className }: ChangeDiffProps) {
  if (rows.length === 0) {
    return <p className={cn('text-sm text-[rgb(var(--text-tertiary))]', className)}>{emptyLabel}</p>
  }
  return (
    <dl className={cn('flex flex-col gap-2 text-sm', className)}>
      {rows.map((row) => (
        <div key={row.field} className="flex items-baseline justify-between gap-3">
          <dt className="text-[rgb(var(--text-secondary))]">{row.label}</dt>
          <dd className="flex min-w-0 flex-wrap items-baseline justify-end gap-1.5 text-right">
            <s className="text-[rgb(var(--text-tertiary))]">
              <span className="sr-only">{wasLabel} </span>
              {row.before}
            </s>
            <ArrowRight className="h-3.5 w-3.5 self-center text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
            <b className="font-semibold text-[rgb(var(--text-primary))]">
              <span className="sr-only">{nowLabel} </span>
              {row.after}
            </b>
          </dd>
        </div>
      ))}
    </dl>
  )
}
