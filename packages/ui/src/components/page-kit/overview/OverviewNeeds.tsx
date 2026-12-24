/**
 * What needs someone and has no hour (rulebook 5.1, TD-2): a titled card of
 * rows, each a 36px area tile, a line, a sub line and one tonal action. Beside
 * the day it wraps the action under the line; on a phone it stays on the row.
 * Nothing in it means it is not drawn (TD-3).
 */
import { useId, type ReactNode } from 'react'
import { cn } from '../../../utils'

export interface NeedRow {
  key: string
  /** The area's glyph, already coloured by the page (area soft ground, area ink). */
  tile: ReactNode
  title: ReactNode
  sub?: ReactNode
  subTone?: 'warning'
  action?: ReactNode
}

export interface OverviewNeedsProps {
  title: ReactNode
  rows: readonly NeedRow[]
  /** Replaces the card when this block couldn't be read. */
  error?: ReactNode
  /** In the side column the action wraps under the line. */
  beside?: boolean
  className?: string
}

export function OverviewNeeds({ title, rows, error, beside = false, className }: OverviewNeedsProps) {
  const id = useId()
  if (!error && rows.length === 0) return null
  return (
    <section aria-labelledby={id} className={cn('mb-5.5 flex min-w-0 flex-col gap-2', className)}>
      <div className="flex items-baseline gap-3">
        <h2 id={id} className="ef-display m-0 text-lg font-semibold leading-6.5 tracking-[-0.01em]">{title}</h2>
      </div>
      {error ?? (
        <div className="overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary">
          {rows.map((r, i) => (
            <div
              key={r.key}
              className={cn(
                'flex items-center gap-3.5 px-4 py-3',
                beside && 'flex-wrap phone:flex-nowrap',
                i > 0 && 'border-t-[0.5px] border-separator',
              )}
            >
              <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-[10px] [&_svg]:h-5 [&_svg]:w-5">
                {r.tile}
              </span>
              <span className={cn('min-w-0 flex-1', beside && 'basis-[calc(100%-64px)] phone:basis-auto')}>
                <b className="block text-phone-subhead font-semibold leading-5">{r.title}</b>
                {r.sub && (
                  <span className={cn('block text-phone-footnote leading-4.5', r.subTone === 'warning' ? 'text-state-warning-fg' : 'text-text-secondary')}>{r.sub}</span>
                )}
              </span>
              {r.action && <span className={cn('flex-none', beside && 'ml-12.5 phone:ml-0')}>{r.action}</span>}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
