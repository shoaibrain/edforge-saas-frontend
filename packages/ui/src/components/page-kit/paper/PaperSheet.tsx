/**
 * A printer's sheet at print layout, shown as a miniature (kit .idc-sheet): white paper with each
 * piece in its slot and the crop gap dashed around it. The sheet is a print preview, read as one
 * image with its own label; the legible piece is the one beside it. Turning to the backs mirrors
 * every row, the way the backs must print so a long-edge two-sided print lands each back behind
 * its own front, and each slot turns over once.
 */
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import { PAPER, SHEET_SHADOW } from '../../school-paper/brand'
import type { PaperDevice } from './device'

export interface SheetLayout {
  /** The sheet at print scale, in CSS pixels. */
  width: number
  height: number
  columns: number
  /** One slot, in CSS pixels. */
  cell: readonly [number, number]
  gap: number
  /** Top and side margins. */
  margin: readonly [number, number]
}

/** Nine CR80 cards, portrait, to a letter sheet with crop gaps (id-cards). */
export const CARD_SHEET: SheetLayout = { width: 949, height: 1342, columns: 3, cell: [244, 387], gap: 18, margin: [72, 90] }

/** The order a sheet's backs print in: each row right to left. */
export function mirrorRows<T>(items: readonly T[], columns: number): T[] {
  const out: T[] = []
  for (let row = 0; row < items.length; row += columns) out.push(...items.slice(row, row + columns).reverse())
  return out
}

function cssMs(name: string, fallback: number): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const ms = raw.endsWith('ms') ? parseFloat(raw) : raw.endsWith('s') ? parseFloat(raw) * 1000 : NaN
  return Number.isFinite(ms) ? ms : fallback
}

export interface PaperSheetProps {
  device: PaperDevice
  /** "Sheet 1, fronts: Lucas Hill, Violet Campbell, …" or "Sheet 1, backs, mirrored". */
  label: string
  /** The pieces in print order (mirror the backs with mirrorRows first). */
  children: ReactNode[]
  /** The backs are showing: each slot turns over when this becomes true. */
  back?: boolean
  layout?: SheetLayout
}

export function PaperSheet({ device, label, children, back = false, layout = CARD_SHEET }: PaperSheetProps) {
  const sheet = useRef<HTMLDivElement>(null)
  const scale = device === 'ipad' ? 0.54 : 0.6

  useLayoutEffect(() => {
    const el = sheet.current
    if (!back || !el || typeof el.animate !== 'function') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const style = getComputedStyle(document.documentElement)
    const easing = style.getPropertyValue('--ease-out').trim() || 'ease-out'
    const duration = cssMs('--duration-slow', 320)
    const runs = Array.from(el.children).map((slot) =>
      slot.animate([{ transform: 'scaleX(.2)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration, easing }),
    )
    return () => runs.forEach((a) => a.cancel())
  }, [back])

  const box: CSSProperties = { width: layout.width * scale, height: layout.height * scale }
  const paper: CSSProperties = {
    width: layout.width,
    height: layout.height,
    transform: `scale(${scale})`,
    gridTemplateColumns: `repeat(${layout.columns}, ${layout.cell[0]}px)`,
    gridAutoRows: layout.cell[1],
    gap: layout.gap,
    padding: `${layout.margin[0]}px ${layout.margin[1]}px`,
    background: PAPER.paper,
    boxShadow: SHEET_SHADOW,
    ['--crop' as string]: PAPER.cropMark,
  }
  return (
    <div className="relative mb-1" style={box}>
      <div
        ref={sheet}
        role="img"
        aria-label={label}
        data-surface="light"
        style={paper}
        className="absolute top-0 left-0 box-border grid origin-top-left rounded-[4px] dark:[filter:var(--paper-night)] [&_.sp-card]:filter-none"
      >
        {children.map((piece, i) => (
          <div key={i} className={SLOT}>
            {piece}
          </div>
        ))}
      </div>
    </div>
  )
}

const SLOT =
  "relative before:pointer-events-none before:absolute before:-inset-[9px] before:rounded-[4px] before:border before:border-dashed before:border-[var(--crop)] before:content-['']"

export interface SheetPagerProps {
  /** "Sheet 1 of 2 · Lucas to James". */
  label: ReactNode
  previousLabel: string
  nextLabel: string
  onPrevious?: () => void
  onNext?: () => void
  /** No sheet before or after: the circle stays, said unavailable, and does nothing. */
  first?: boolean
  last?: boolean
}

const CIRCLE = cn(
  'ef-glass-clear-control relative z-[1] grid size-9 flex-none cursor-pointer place-items-center rounded-full text-text-primary active:scale-[.92] after:absolute after:-inset-1 after:content-[""] [&>svg]:size-5',
  focusRing,
)

export function SheetPager({ label, previousLabel, nextLabel, onPrevious, onNext, first, last }: SheetPagerProps) {
  return (
    <div className="ml-auto flex items-center gap-2.5 text-sm leading-5.5 text-text-secondary">
      <button type="button" className={CIRCLE} aria-label={previousLabel} aria-disabled={first || undefined} onClick={first ? undefined : onPrevious}>
        <ChevronLeft aria-hidden="true" strokeWidth={1.75} />
      </button>
      <span>{label}</span>
      <button type="button" className={CIRCLE} aria-label={nextLabel} aria-disabled={last || undefined} onClick={last ? undefined : onNext}>
        <ChevronRight aria-hidden="true" strokeWidth={1.75} />
      </button>
    </div>
  )
}
