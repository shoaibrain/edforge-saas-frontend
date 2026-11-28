/**
 * The footer of a page-kit list: which rows are showing, rows per page, and
 * the pages. Page numbers collapse to the first, the last and the two around
 * the current one, with an ellipsis between. The parent owns the page (in the
 * URL), so a refresh or a shared link lands on the same rows.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn, focusRing } from '../../utils'

export interface PagerLabels {
  /** "1–50 of 515" */
  range: (from: number, to: number, total: number) => string
  rowsPerPage: string
  previous: string
  next: string
  page: (page: number) => string
  /** Accessible name of the page list. */
  nav: string
}

export interface PagerProps {
  page: number
  pages: number
  from: number
  to: number
  total: number
  size: number
  sizes?: readonly number[]
  onPage: (page: number) => void
  onSize?: (size: number) => void
  labels: PagerLabels
  className?: string
}

/** The page numbers to show, with `null` for a gap. */
export function pagerSlots(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const near = [page - 1, page, page + 1].filter((n) => n > 1 && n < pages)
  if (near.length === 0) near.push(page <= 1 ? 2 : pages - 1)
  const slots: (number | null)[] = [1]
  if (near[0]! > 2) slots.push(null)
  slots.push(...near)
  if (near[near.length - 1]! < pages - 1) slots.push(null)
  slots.push(pages)
  return slots
}

const STEP =
  'inline-flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-sm font-semibold tabular-nums transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40'
const IDLE = 'text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-primary))]'

export function Pager({ page, pages, from, to, total, size, sizes = [25, 50, 100], onPage, onSize, labels, className }: PagerProps) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 text-sm text-[rgb(var(--text-secondary))]', className)}>
      <span className="flex items-center gap-4">
        <span aria-live="polite" className="tabular-nums">
          {labels.range(from, to, total)}
        </span>
        {onSize && total > (sizes[0] ?? 0) && (
          <label className="flex items-center gap-2">
            <span>{labels.rowsPerPage}</span>
            <select
              value={size}
              onChange={(e) => onSize(Number(e.target.value))}
              className={cn(
                'h-8 rounded-full border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] pl-3 pr-7 text-sm font-semibold text-[rgb(var(--text-primary))]',
                focusRing,
              )}
            >
              {sizes.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
      </span>
      {pages > 1 && (
        <nav aria-label={labels.nav} className="flex items-center gap-1">
          <button type="button" className={cn(STEP, IDLE, focusRing)} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={labels.previous}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          {pagerSlots(page, pages).map((n, i) =>
            n === null ? (
              <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-[rgb(var(--text-tertiary))]">
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                className={cn(STEP, focusRing, n === page ? 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]' : IDLE)}
                aria-label={labels.page(n)}
                aria-current={n === page ? 'page' : undefined}
                onClick={() => onPage(n)}
              >
                {n}
              </button>
            ),
          )}
          <button type="button" className={cn(STEP, IDLE, focusRing)} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={labels.next}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
      )}
    </div>
  )
}

export interface CursorPagerLabels {
  previous: string
  next: string
  /** Accessible name of the pager. */
  nav: string
  /** "Page 2" — cursor lists have no totals. */
  page?: (page: number) => string
}

/**
 * Prev/Next for cursor-paged lists, which know neither the page count nor
 * the total (result cards, rosters). The parent keeps the cursor stack.
 */
export function CursorPager({ page, hasPrev, hasNext, onPrev, onNext, labels, className }: { page?: number; hasPrev: boolean; hasNext: boolean; onPrev: () => void; onNext: () => void; labels: CursorPagerLabels; className?: string }) {
  if (!hasPrev && !hasNext) return null
  return (
    <nav aria-label={labels.nav} className={cn('flex items-center justify-end gap-2 text-sm text-[rgb(var(--text-secondary))]', className)}>
      {page !== undefined && labels.page && <span className="mr-auto tabular-nums">{labels.page(page)}</span>}
      <button type="button" className={cn(STEP, IDLE, focusRing, 'gap-1 px-3')} disabled={!hasPrev} onClick={onPrev}>
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        {labels.previous}
      </button>
      <button type="button" className={cn(STEP, IDLE, focusRing, 'gap-1 px-3')} disabled={!hasNext} onClick={onNext}>
        {labels.next}
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </nav>
  )
}
