/**
 * Hand-drawn charts for the overviews (Round 4, C-08): no chart library, the
 * crayon tokens only, tabular figures. Each chart is drawn inside a
 * `ChartFigure`, which carries the chart's name, its one-sentence takeaway
 * and the same figures as a table for screen readers, so the drawing itself
 * is hidden from them.
 *
 * - `ProgressBarChart`: one share of a whole ("collected of billed");
 * - `HorizontalBars`: a few named amounts against each other ("owed by age",
 *   "paid by method"), labels on the left, figures on the right;
 * - `ColumnChart`: amounts over an ordered run ("by month", "by grade").
 *
 * None of these reads anything: every figure comes from the page's own reads,
 * and a figure the page does not have is left out, never drawn as 0.
 */
import { useId, type ReactNode } from 'react'
import { cn, focusRing } from '../../utils'
import type { PulseTone } from './Pulse'

export type ChartTone = PulseTone | 'rest'

const FILL: Record<ChartTone, string> = {
  blue: 'bg-[rgb(var(--crayon-blue))]',
  violet: 'bg-[rgb(var(--crayon-violet))]',
  orange: 'bg-[rgb(var(--crayon-orange))]',
  teal: 'bg-[rgb(var(--crayon-teal))]',
  gold: 'bg-[rgb(var(--crayon-gold))]',
  red: 'bg-[rgb(var(--crayon-red))]',
  rest: 'bg-[rgb(var(--text-tertiary)/0.45)]',
}

const TRACK = 'bg-[rgb(var(--background-tertiary))]'

/** A share of a whole as a width, at least a sliver when it is above 0. */
function share(value: number, max: number): string {
  if (!(max > 0) || !(value > 0)) return '0%'
  return `${Math.max(1.5, Math.min(100, (value / max) * 100))}%`
}

export interface ChartTable {
  /** The table's caption; the figure's title when left out. */
  caption?: string
  /** Column heads, the first naming the rows ("Age", "Method"). */
  head: readonly string[]
  /** One row per bar, cells already written in the reader's digits. */
  rows: ReadonlyArray<readonly ReactNode[]>
}

export interface ChartFigureProps {
  /** The chart's name, bold in the head row: "Owed by age". */
  title: ReactNode
  /** The one sentence the chart says, quiet after the name. */
  takeaway?: ReactNode
  /** The chart's one link, at the end of the head row. An arrow follows it. */
  more?: { label: ReactNode; href?: string; onClick?: () => void }
  /** The same figures as a table, for screen readers. */
  table: ChartTable
  /** A quiet line under the chart: what sits outside it ("Previous dues …"). */
  foot?: ReactNode
  children: ReactNode
  className?: string
}

/**
 * A chart on the overview surface: the band's head row (name, takeaway, one
 * link), the drawing, and the figures again as a screen-reader table.
 */
export function ChartFigure({ title, takeaway, more, table, foot, children, className }: ChartFigureProps) {
  const id = useId()
  return (
    <figure aria-labelledby={`${id}-t`} className={cn('m-0 overflow-hidden rounded-2xl bg-[rgb(var(--background-primary))]', className)}>
      <figcaption className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b-[0.5px] border-[rgb(var(--border-primary)/0.15)] px-3.5 py-2.25 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))] md:px-5 lg:py-1.5">
        <b id={`${id}-t`} className="font-semibold text-[rgb(var(--text-primary))]">{title}</b>
        {takeaway && (
          <span>
            <span aria-hidden="true">· </span>
            {takeaway}
          </span>
        )}
        {more && (
          <a
            href={more.href ?? '#'}
            onClick={more.onClick ? (e) => { e.preventDefault(); more.onClick?.() } : undefined}
            className={cn('ml-auto inline-flex min-h-11 items-center gap-1 rounded-md font-semibold text-[rgb(var(--tint))] no-underline [@media(pointer:fine)]:min-h-6', focusRing)}
          >
            {more.label}
            <span aria-hidden="true">→</span>
          </a>
        )}
      </figcaption>
      <div aria-hidden="true" className="px-3.5 py-3 md:px-5 md:py-3.5">
        {children}
      </div>
      {foot && <p className="m-0 px-3.5 pb-3 text-phone-footnote text-[rgb(var(--text-secondary))] md:px-5">{foot}</p>}
      <table className="sr-only">
        <caption>{table.caption ?? title}</caption>
        <thead>
          <tr>
            {table.head.map((h, i) => (
              <th key={i} scope="col">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (c === 0 ? <th key={c} scope="row">{cell}</th> : <td key={c}>{cell}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

export interface ProgressBarChartProps {
  value: number
  max: number
  tone?: ChartTone
  /** Under the bar, at its start: "Collected NPR 14.6 lakh". */
  start?: ReactNode
  /** Under the bar, at its end: "of NPR 21.5 lakh billed". */
  end?: ReactNode
  /** Large, before the bar: "68%". */
  lead?: ReactNode
}

/** One share of a whole: a thick bar on its track, the figures under it. */
export function ProgressBarChart({ value, max, tone = 'teal', start, end, lead }: ProgressBarChartProps) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center gap-3">
        {lead && <span className="text-phone-title3 font-semibold tabular-nums text-[rgb(var(--text-primary))]">{lead}</span>}
        <span aria-hidden="true" data-chart="progress" className={cn('block h-3 min-w-0 flex-1 overflow-hidden rounded-full', TRACK)}>
          <span data-chart-bar="" className={cn('block h-full rounded-full', FILL[tone])} style={{ width: share(value, max) }} />
        </span>
      </div>
      {(start || end) && (
        <span className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-phone-footnote tabular-nums text-[rgb(var(--text-secondary))]">
          <span>{start}</span>
          <span>{end}</span>
        </span>
      )}
    </div>
  )
}

export interface ChartBar {
  id: string
  label: ReactNode
  value: number
  /** The figure as written beside the bar, in the reader's digits. */
  display: ReactNode
  tone: ChartTone
}

/**
 * A few named amounts against each other: label, bar on its track, figure.
 * Bars are scaled to the largest unless `max` is given.
 */
export function HorizontalBars({ bars, max }: { bars: readonly ChartBar[]; max?: number }) {
  const top = max ?? bars.reduce((n, b) => Math.max(n, b.value), 0)
  return (
    <ul className="m-0 grid list-none grid-cols-[minmax(4.5rem,auto)_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 p-0">
      {bars.map((b) => (
        <li key={b.id} data-chart-row={b.id} className="contents">
          <span className="truncate text-phone-footnote text-[rgb(var(--text-secondary))]">{b.label}</span>
          <span className={cn('block h-2.5 overflow-hidden rounded-full', TRACK)}>
            <span data-chart-bar="" className={cn('block h-full rounded-full', FILL[b.tone])} style={{ width: share(b.value, top) }} />
          </span>
          <span className="text-right text-phone-footnote font-semibold tabular-nums text-[rgb(var(--text-primary))]">{b.display}</span>
        </li>
      ))}
    </ul>
  )
}

/** Amounts over an ordered run: a column per step, its label under it, its figure over it. */
export function ColumnChart({ columns, max, height = 'h-28' }: { columns: readonly ChartBar[]; max?: number; height?: string }) {
  const top = max ?? columns.reduce((n, c) => Math.max(n, c.value), 0)
  return (
    <div
      className="grid items-end gap-1.5"
      // allow-presentation-style: the column count is the data's length
      style={{ gridTemplateColumns: `repeat(${Math.max(1, columns.length)}, minmax(1.75rem, 1fr))` }}
    >
      {columns.map((c) => (
        <div key={c.id} data-chart-row={c.id} className="flex min-w-0 flex-col items-center gap-1">
          <span className="truncate text-xs font-semibold tabular-nums text-[rgb(var(--text-primary))]">{c.display}</span>
          <span className={cn('flex w-full max-w-10 items-end overflow-hidden rounded-md', TRACK, height)}>
            <span data-chart-bar="" className={cn('block w-full rounded-md', FILL[c.tone])} style={{ height: share(c.value, top) }} />
          </span>
          <span className="w-full truncate text-center text-xs text-[rgb(var(--text-secondary))]">{c.label}</span>
        </div>
      ))}
    </div>
  )
}
