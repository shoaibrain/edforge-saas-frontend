/**
 * DataTableFiltersSheet — the phone (<640px) home for a toolbar's filters.
 *
 * One "Filters" trigger (with an active-count badge) opens a bottom `Sheet`
 * that stacks every filter control full-width: the primary filter, client
 * faceted filters and the page's overflow filters. The controls stay owned
 * (and controlled) by the page, so changes apply live; "Show results" just
 * closes the sheet and "Clear all" fans out to every clear callback.
 */
import { useState, type ReactNode } from 'react'
import { ListFilter } from 'lucide-react'
import { Sheet } from '../Sheet'
import { Button } from '../Button'
import { cn } from '../../utils'
import { FILTER_COUNT_BADGE_CLASS, filterTriggerClass } from './DataTableMoreFilters'
import type { DataTableLabels } from './types'

export interface DataTableFiltersSheetProps {
  /** Filter controls, stacked full-width in the sheet body. */
  children: ReactNode
  /** Number of active filters (drives the badge and the Clear all button). */
  activeCount: number
  /** Clears every filter the sheet holds. */
  onClearAll?: () => void
  labels: DataTableLabels
}

export function DataTableFiltersSheet({
  children,
  activeCount,
  onClearAll,
  labels,
}: DataTableFiltersSheetProps) {
  const [open, setOpen] = useState(false)
  const active = activeCount > 0

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-filters-trigger=""
        className={filterTriggerClass(active)}
      >
        <ListFilter className="h-3.5 w-3.5" aria-hidden="true" />
        {labels.filters}
        {active && (
          <span className={FILTER_COUNT_BADGE_CLASS} data-filters-count="">
            {activeCount}
          </span>
        )}
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={labels.filters}
        footer={
          <div className="flex w-full items-center gap-3">
            {active && onClearAll && (
              <Button variant="ghost" onClick={onClearAll} className="flex-shrink-0">
                {labels.clearAllFilters}
              </Button>
            )}
            <Button onClick={() => setOpen(false)} className="flex-1">
              {labels.showResults}
            </Button>
          </div>
        }
      >
        {/* Controls arrive with desktop widths (w-36, w-40, max-w-60 …);
            stretch each one — and a FilterSelect's own trigger — to the
            sheet width. */}
        <div
          data-filters-body=""
          className={cn(
            'flex flex-col gap-4',
            '[&>*]:!w-full [&>*]:!max-w-none',
            '[&>*>button]:!w-full [&>*>button]:!max-w-none',
          )}
        >
          {children}
        </div>
      </Sheet>
    </>
  )
}
