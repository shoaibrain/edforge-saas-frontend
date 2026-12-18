/**
 * Against the class: one person's marks beside the class, one line per
 * subject (the review's `.smx`). The bar is the person's mark in full ink on
 * a quiet track; a thin grey tick is the class average. A line with no
 * average has no tick, and the key is dropped when no line has one.
 *
 * Each line is one picture with its own sentence (`ariaLabel`); the figure at
 * the end is the caller's, in the reader's digits.
 */
import type { ReactNode } from 'react'
import { cn } from '../../utils'

export interface AgainstTheClassRow {
  key: string
  /** The subject: "Mathematics". */
  label: ReactNode
  value: number
  /** Full marks the value is out of. */
  max: number
  /** The class average on the same scale; null or left out when unknown. */
  average?: number | null
  /** The figure at the end, already formatted: "91". */
  display: ReactNode
  /** "Mathematics: 91 of 100, class average 64". */
  ariaLabel: string
}

export interface AgainstTheClassProps {
  rows: readonly AgainstTheClassRow[]
  /** Over the lines: "First terminal · out of 100". */
  caption?: ReactNode
  /** The key for the tick: "class average". */
  averageLabel: string
  /** One line under the lines that says what they show. */
  note?: ReactNode
  className?: string
}

const pct = (v: number, max: number) => (max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0)

export function AgainstTheClass({ rows, caption, averageLabel, note, className }: AgainstTheClassProps) {
  const anyAverage = rows.some((r) => r.average != null)
  return (
    <div className={cn('flex flex-col', className)} data-against-the-class="">
      {(caption || anyAverage) && (
        <div className="mb-3.5 flex flex-wrap items-center gap-3">
          {caption && <span className="text-[0.8125rem] leading-[1.125rem] text-text-secondary">{caption}</span>}
          <span className="flex-1" />
          {anyAverage && (
            <span className="inline-flex items-center gap-1 text-xs leading-4 text-text-secondary">
              <i aria-hidden="true" className="inline-block h-3 w-0.5 rounded-[2px] bg-text-tertiary" />
              {averageLabel}
            </span>
          )}
        </div>
      )}
      <ul className="m-0 grid list-none grid-cols-[minmax(6rem,9.375rem)_minmax(0,1fr)_2.25rem] items-center gap-x-3.5 gap-y-3 p-0">
        {rows.map((r) => (
          <li key={r.key} className="contents">
            <span className="text-[0.8125rem] font-medium leading-[1.125rem] text-text-primary">{r.label}</span>
            <span role="img" aria-label={r.ariaLabel} className="relative h-5">
              <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-[2px] bg-track" />
              <span aria-hidden="true" className="absolute start-0 top-1/2 h-1.5 -translate-y-1/2 rounded-md bg-text-primary" style={{ width: `${pct(r.value, r.max)}%` }} />
              {r.average != null && (
                <span aria-hidden="true" data-average="" className="absolute top-0.5 h-4 w-0.5 rounded-[2px] bg-text-tertiary" style={{ insetInlineStart: `calc(${pct(r.average, r.max)}% - 1px)` }} />
              )}
            </span>
            <span className="text-end text-[0.8125rem] font-semibold leading-[1.125rem] text-text-primary tabular-nums">{r.display}</span>
          </li>
        ))}
      </ul>
      {note && <p className="m-0 mt-3.5 text-[0.8125rem] leading-[1.125rem] text-text-secondary">{note}</p>}
    </div>
  )
}
