/**
 * The calendar item tile (CL-7): a warm neutral fill with the layer's dot, the
 * title whole or in its short form, sublines whole or not at all, and status as
 * its own amber word. Exams are violet-soft with violet-ink words. A picked
 * tile is tint-soft with a 1.5px tint-ink ring (C-3). Month, Day, Year and
 * Schedule draw the same tile.
 */
import type { CSSProperties, ReactNode } from 'react'
import { cn, focusRingInset } from '@edforge/ui'
import { fitVariants } from '../../lib/calendar/fit'
import type { LayerId } from '../../lib/calendar/search'
import { LayerDot } from './LayerDot'
import { useFitVariant } from './useFit'

export interface ItemTileProps {
  layer: LayerId
  title: string
  /** Sublines, each a list of parts joined by " · "; the time first, the place last. */
  lines?: readonly (readonly string[])[]
  /** A status word in amber: "Waiting for you". */
  status?: string
  exam?: boolean
  picked?: boolean
  /** One line, for an all-day bar. */
  bar?: boolean
  /** The spoken name. */
  label: string
  onSelect?: () => void
  className?: string
  style?: CSSProperties
  children?: ReactNode
}

export function ItemTile({ layer, title, lines = [], status, exam, picked, bar, label, onSelect, className, style, children }: ItemTileProps) {
  const variants = fitVariants(title, lines)
  const [ref, shown] = useFitVariant<HTMLElement>(variants, `${title}|${lines.map((l) => l.join('·')).join('|')}|${status ?? ''}`)
  const fill = picked
    ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))] shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]'
    : exam
      ? 'bg-[rgb(var(--cal-exam-soft))] text-[rgb(var(--cal-exam-ink))]'
      : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]'
  const body = (
    <>
      <span className={cn('relative block ps-[11px] text-xs font-semibold leading-[15px]', bar && 'truncate')}>
        <LayerDot layer={layer} className="absolute start-0 top-[4px]" />
        {shown.title}
        {status && <em className="ms-1 font-semibold not-italic text-[rgb(var(--state-warning-fg))]">{status}</em>}
      </span>
      {!bar &&
        shown.lines.map((line) => (
          <span key={line} className="block text-xs leading-[15px] text-[rgb(var(--text-secondary))]">
            {line}
          </span>
        ))}
      {children}
    </>
  )
  const base = cn(
    'box-border flex min-w-0 flex-col gap-px overflow-hidden rounded-[7px] px-2 py-1 text-start',
    fill,
    onSelect && focusRingInset,
    className,
  )
  if (!onSelect) {
    return (
      <span ref={ref} data-tile={layer} aria-label={label} className={base} style={style}>
        {body}
      </span>
    )
  }
  return (
    <button ref={ref as never} type="button" data-tile={layer} aria-pressed={picked} aria-label={label} onClick={onSelect} className={base} style={style}>
      {body}
    </button>
  )
}
