/**
 * The footer of a page-kit list: which rows are showing, rows per page, and
 * the pages. Page numbers collapse to the first, the last and the two around
 * the current one, with an ellipsis between. The parent owns the page (in the
 * URL), so a refresh or a shared link lands on the same rows.
 *
 * 25 rows a page by default, 25 / 50 / 100 on tablet and desktop (#790
 * S6-06). The phone keeps "25 of 186 · Show 25 more" (`variant="more"`, or
 * `auto` to choose by width): each tap shows the next 25 under the ones
 * already there. `devicePage` pages the loaded rows on the device; where the
 * backend pages, `CursorPager` takes over (Prev / Next, or Show 25 more).
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { usePagerLabels, type AllPagerLabels, type PagerLabels, type PagerVariant } from './pager-model'

export interface PagerProps {
  page: number
  pages: number
  from: number
  to: number
  total: number
  size: number
  /** @default [25, 50, 100] */
  sizes?: readonly number[]
  onPage: (page: number) => void
  onSize?: (size: number) => void
  /** Overrides for the `common.pager` words. */
  labels?: Partial<PagerLabels>
  /** @default 'pages' */
  variant?: PagerVariant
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
  'inline-flex h-8 min-w-8 touch:h-11 touch:min-w-11 items-center justify-center rounded-full px-2 text-sm font-semibold tabular-nums transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40'
const IDLE = 'text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-primary))]'
const SELECT =
  'h-8 touch:h-11 rounded-full border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] pl-3 pr-7 text-sm font-semibold text-[rgb(var(--text-primary))]'
const MORE =
  'flex min-h-12 w-full items-center justify-center rounded-xl border-0 bg-transparent px-4 text-base font-semibold text-[rgb(var(--tint))] active:bg-[rgb(var(--background-tertiary))] disabled:opacity-60'

function SizeSelect({ size, sizes, onSize, label }: { size: number; sizes: readonly number[]; onSize: (size: number) => void; label: string }) {
  return (
    <label className="flex items-center gap-2">
      <span>{label}</span>
      <select value={size} onChange={(e) => onSize(Number(e.target.value))} className={cn(SELECT, focusRing)}>
        {sizes.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </label>
  )
}

/** The phone's footer: "25 of 186" and one "Show 25 more". */
function ShowMore({ shown, total, count, onMore, busy, labels, className }: { shown: number; total?: number; count: number; onMore: () => void; busy?: boolean; labels: AllPagerLabels; className?: string }) {
  if (total === undefined && count === 0) return null
  return (
    <div className={cn('flex flex-col items-center gap-1 text-sm text-[rgb(var(--text-secondary))]', className)}>
      {total !== undefined && (
        <span aria-live="polite" className="tabular-nums">
          {labels.shown(shown, total)}
        </span>
      )}
      {count > 0 && (
        <button type="button" onClick={onMore} disabled={busy} aria-busy={busy || undefined} className={cn(MORE, focusRing)}>
          {labels.showMore(count)}
        </button>
      )}
    </div>
  )
}

export function Pager({ page, pages, from, to, total, size, sizes = [25, 50, 100], onPage, onSize, labels: overrides, variant = 'pages', className }: PagerProps) {
  const defaults = usePagerLabels()
  const labels: AllPagerLabels = { ...defaults, ...overrides }
  const isPhone = useIsPhone()
  if (variant === 'more' || (variant === 'auto' && isPhone)) {
    return <ShowMore shown={to} total={total} count={Math.min(size, Math.max(0, total - to))} onMore={() => onPage(page + 1)} labels={labels} className={className} />
  }
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 text-sm text-[rgb(var(--text-secondary))]', className)}>
      <span className="flex items-center gap-4">
        <span aria-live="polite" className="tabular-nums">
          {labels.range(from, to, total)}
        </span>
        {onSize && total > (sizes[0] ?? 0) && <SizeSelect size={size} sizes={sizes} onSize={onSize} label={labels.rowsPerPage} />}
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
  rowsPerPage?: string
  /** Phone: "25 of 186", when the server gives the total. */
  shown?: (shown: number, total: number) => string
  /** Phone: "Show 25 more". */
  showMore?: (count: number) => string
}

export interface CursorPagerProps {
  page?: number
  hasPrev: boolean
  hasNext: boolean
  onPrev: () => void
  /** The next page; with the phone variant, the next rows under the ones shown. */
  onNext: () => void
  /** Overrides for the `common.pager` words. */
  labels?: Partial<CursorPagerLabels>
  /** Rows a read asks for: 25 / 50 / 100 on tablet and desktop. */
  size?: number
  /** @default [25, 50, 100] */
  sizes?: readonly number[]
  onSize?: (size: number) => void
  /** @default 'pages' */
  variant?: PagerVariant
  /** Phone: the rows shown so far, and the server's total for the whole scope when it gives one. */
  shown?: number
  total?: number
  /** A read for the next rows is in flight. */
  loading?: boolean
  className?: string
}

/**
 * Prev/Next for cursor-paged lists, which know neither the page count nor
 * the total (result cards, rosters). The parent keeps the cursor stack. On a
 * phone (`variant="more"` or `auto`) it is one "Show 25 more" under the rows,
 * with "25 of 186" when the server gives the total, never a count of what
 * happens to be loaded.
 */
export function CursorPager({ page, hasPrev, hasNext, onPrev, onNext, labels: overrides, size, sizes = [25, 50, 100], onSize, variant = 'pages', shown, total, loading, className }: CursorPagerProps) {
  const defaults = usePagerLabels()
  const labels: AllPagerLabels = { ...defaults, ...overrides }
  const isPhone = useIsPhone()
  if (variant === 'more' || (variant === 'auto' && isPhone)) {
    const left = total !== undefined && shown !== undefined ? Math.max(0, total - shown) : Infinity
    const count = hasNext ? Math.min(size ?? 25, left) : 0
    return <ShowMore shown={shown ?? 0} total={shown !== undefined ? total : undefined} count={count} onMore={onNext} busy={loading} labels={labels} className={className} />
  }
  const showPage = page !== undefined && overrides?.page !== undefined
  const showSize = !!onSize && size !== undefined
  if (!hasPrev && !hasNext && !showSize) return null
  return (
    <nav aria-label={labels.nav} className={cn('flex items-center justify-end gap-2 text-sm text-[rgb(var(--text-secondary))]', className)}>
      {showPage && <span className="mr-auto tabular-nums">{labels.page(page)}</span>}
      {showSize && (
        <span className={cn(!showPage && 'mr-auto')}>
          <SizeSelect size={size} sizes={sizes} onSize={onSize} label={labels.rowsPerPage} />
        </span>
      )}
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
