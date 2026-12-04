/**
 * AreaTile — a row led by its area's coloured icon tile (#717 F0b, CL-02).
 * Area colour reaches a screen only through this tile and the chart colours;
 * everything else stays neutral.
 */
import type { MouseEvent, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { CRAYON_FILL, type AreaTone, type CrayonHue } from './tones'

export interface AreaTileProps {
  area: AreaTone
  icon: LucideIcon
  /** Small line above the content, e.g. "Finance". */
  label?: string
  children: ReactNode
  className?: string
}

const TILE: Record<AreaTone, string> = {
  academics: 'bg-[rgb(var(--area-academics-tile))]',
  finance: 'bg-[rgb(var(--area-finance-tile))]',
  people: 'bg-[rgb(var(--area-people-tile))]',
}

export function AreaTile({ area, icon: Icon, label, children, className }: AreaTileProps) {
  return (
    <div data-area={area} className={cn('flex min-w-0 items-center gap-3', className)}>
      <span
        aria-hidden="true"
        data-tile=""
        className={cn(
          /* allow-hardcoded-color: white icon on the saturated area tile in both themes (--on-tint turns dark in dark mode) */
          'grid h-10 w-10 shrink-0 place-items-center rounded-[10px] text-white',
          TILE[area],
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        {label && <p className="m-0 text-xs font-semibold text-[rgb(var(--text-secondary))]">{label}</p>}
        {children}
      </div>
    </div>
  )
}

type FigureTone = 'warning' | 'info' | 'danger' | 'success'

const NOTE_TONE: Record<FigureTone, string> = {
  warning: 'font-semibold text-[rgb(var(--state-warning-fg))]',
  info: 'font-semibold text-[rgb(var(--state-info-fg))]',
  danger: 'font-semibold text-[rgb(var(--state-danger-fg))]',
  success: 'font-semibold text-[rgb(var(--state-success-fg))]',
}

export interface OverviewTileProps {
  /** The crayon of the place's chip (D1). */
  tone: CrayonHue
  icon: LucideIcon
  /** The place: "Classes". */
  label: string
  /** The figure: "40". */
  figure: ReactNode
  /** One line under the figure: "2 not marked today". */
  note?: ReactNode
  /** Colours the note when it is a status. */
  noteTone?: FigureTone
  href?: string
  onPress?: () => void
  className?: string
}

/**
 * A module overview tile (#756 §3.3, board A1): two per row, min 128 high, padding 14, radius 20. It opens its place.
 */
export function OverviewTile({ tone, icon: Icon, label, figure, note, noteTone, href, onPress, className }: OverviewTileProps) {
  const cls = cn(
    'box-border flex min-h-32 flex-col items-start gap-1.5 rounded-[20px] border-0 bg-[rgb(var(--background-secondary))] p-3.5 text-left text-[rgb(var(--text-primary))] no-underline',
    (href !== undefined || onPress) && cn('active:bg-[rgb(var(--background-tertiary))]', focusRing),
    className,
  )
  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          /* allow-hardcoded-color: white icon on the saturated crayon chip in both themes, as AreaTile */
          'grid h-8 w-8 flex-none place-items-center rounded-[9px] text-white',
          CRAYON_FILL[tone],
        )}
      >
        <Icon strokeWidth={2.2} className="h-4.5 w-4.5" />
      </span>
      <span className="mt-1 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{label}</span>
      <span className="text-phone-title2 font-bold leading-7.5 tracking-[-0.02em] tabular-nums">{figure}</span>
      {note && <span className={cn('text-phone-footnote leading-4.25', noteTone ? NOTE_TONE[noteTone] : 'text-[rgb(var(--text-tertiary))]')}>{note}</span>}
    </>
  )
  if (href !== undefined) {
    const onClick = onPress
      ? (e: MouseEvent<HTMLAnchorElement>) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return
          e.preventDefault()
          onPress()
        }
      : undefined
    return (
      <a href={href} onClick={onClick} className={cls}>
        {content}
      </a>
    )
  }
  if (onPress) {
    return (
      <button type="button" onClick={onPress} className={cls}>
        {content}
      </button>
    )
  }
  return <div className={cls}>{content}</div>
}

export interface StatTileProps {
  label: string
  figure: ReactNode
  /** Colours the figure when it is a status ("Overdue" in danger ink). */
  figureTone?: FigureTone
  note?: ReactNode
  className?: string
}

const FIGURE_TONE: Record<FigureTone, string> = {
  warning: 'text-[rgb(var(--state-warning-fg))]',
  info: 'text-[rgb(var(--state-info-fg))]',
  danger: 'text-[rgb(var(--state-danger-fg))]',
  success: 'text-[rgb(var(--state-success-fg))]',
}

/**
 * A stat tile, the spec's "stat card" (#756 §3.3, boards F1, E1): padding 14, radius 20, the figure at 22 / 28.
 */
export function StatTile({ label, figure, figureTone, note, className }: StatTileProps) {
  return (
    <div className={cn('rounded-[20px] bg-[rgb(var(--background-secondary))] p-3.5', className)}>
      <div className="text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{label}</div>
      <div className={cn('mt-1 text-phone-title3 font-bold leading-7 tracking-[-0.02em] tabular-nums', figureTone ? FIGURE_TONE[figureTone] : 'text-[rgb(var(--text-primary))]')}>
        {figure}
      </div>
      {note && <div className="mt-0.5 text-phone-footnote text-[rgb(var(--text-tertiary))]">{note}</div>}
    </div>
  )
}
