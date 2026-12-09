/**
 * ListToolbar — the one data view's toolbar for every phone list (#756 §6.5,
 * boards L1 to L4): the search field (flex 1, 44 high) with a 44 × 44 filter
 * button beside it, and the applied filters as removable chips below. With
 * filters on, the button turns tint-soft and carries a count badge in the
 * tint. Pass it as MobilePageFrame's `accessory`: the frame makes it stick
 * under the compact bar and gives it the glass and the hairline when stuck.
 *
 * On tablet and desktop (`layout="desktop"`, #790 S6-03) the same parts sit
 * on one line, as the P-2 boards draw the pill toolbar: the search pill at
 * 320 px (40 high, the shape of the pills beside it; it gives up width to
 * 160 px before the line wraps), the filter controls
 * (`controls`: pills, or the filter button with its label), then the list's
 * own end controls (`end`: view switch, Export). The chips stay below, so
 * the URL and the filters are the same on every width.
 *
 * ListFilterEmpty is the list's honest empty state when filters leave nothing
 * (L3): "No {list} match these filters" and "Clear filters". It never goes blank.
 */
import type { ReactNode } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { RemovableFilterChips, type RemovableChip } from '../page-kit/FilterChips'
import { SearchBar, type SearchBarProps } from './SearchBar'
import { useHigLabels } from './labels'

export interface ListToolbarProps {
  /** The list's name in running text, lower case and plural: "students". Fills "Search {list}". */
  listName: string
  /** The committed search text. */
  search: string
  /** Called after the SearchBar's debounce. */
  onSearch: (value: string) => void
  /** Overrides "Search {list}" when the list searches something more specific. */
  placeholder?: string
  /** The search field's accessible name when the placeholder is not enough. Defaults to the placeholder. */
  searchLabel?: string
  /** The longest search the server accepts. */
  maxLength?: number
  inputMode?: SearchBarProps['inputMode']
  debounceMs?: number
  minChars?: number
  /** Focus the search field once the page has arrived (SearchBar `focusOnArrival`). */
  focusSearch?: boolean
  /** The applied filters, one chip each (see `appliedFilters`). */
  chips: readonly RemovableChip[]
  onRemoveChip: (id: string) => void
  /** Opens the FilterSheet. On desktop, leave it out when `controls` holds the filter pills. */
  onOpenFilters?: () => void
  /** `phone` (default): search and the 44 × 44 filter button. `desktop`: one line with pills and end controls. */
  layout?: 'phone' | 'desktop'
  /** Desktop: the filter pills beside the search (PillSelect, FilterSelect). */
  controls?: ReactNode
  /** Desktop: the controls at the line's end (view switch, Export). */
  end?: ReactNode
  className?: string
}

export function ListToolbar({
  listName,
  search,
  onSearch,
  placeholder,
  searchLabel,
  maxLength,
  inputMode,
  debounceMs,
  minChars,
  focusSearch,
  chips,
  onRemoveChip,
  onOpenFilters,
  layout = 'phone',
  controls,
  end,
  className,
}: ListToolbarProps) {
  const labels = useHigLabels()
  const count = chips.length
  if (layout === 'desktop') {
    return (
      <div className={cn('flex flex-col gap-2', className)} data-layout="desktop">
        {/* On touch every control on the line is at least 44 high (HQ QA P1-8), the list's own end controls included. */}
        <div className="flex flex-wrap items-center gap-2.5 touch:[&_:is(button,a[href],select)]:min-h-11">
          <SearchBar
            value={search}
            onChange={onSearch}
            placeholder={placeholder ?? labels.searchList(listName)}
            aria-label={searchLabel}
            maxLength={maxLength}
            inputMode={inputMode}
            debounceMs={debounceMs}
            minChars={minChars}
            focusOnArrival={focusSearch}
            shape="pill"
            // 320 px where the line has room; down to 160 px before the controls wrap to a second line.
            className="min-w-0 max-w-80 flex-[1_1_10rem]"
          />
          {onOpenFilters && (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={count > 0 ? labels.filtersOn(count) : labels.filters}
              data-filters-on={count > 0 ? 'true' : 'false'}
              onClick={onOpenFilters}
              className={cn(
                'inline-flex h-11 flex-none items-center gap-2 rounded-xl border-0 px-3.5 text-sm font-semibold',
                count > 0
                  ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'
                  : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
                focusRing,
              )}
            >
              <SlidersHorizontal aria-hidden="true" strokeWidth={2.2} className="h-4.5 w-4.5" />
              <span aria-hidden="true">{labels.filters}</span>
              {count > 0 && (
                <span aria-hidden="true" className="h-4.5 min-w-4.5 rounded-[9px] bg-[rgb(var(--tint))] px-1.25 text-center text-2xs font-bold leading-4.5 tabular-nums text-[rgb(var(--background-secondary))]">
                  {labels.number(count)}
                </span>
              )}
            </button>
          )}
          {controls}
          {end && (
            <>
              <span className="flex-1" />
              <span className="flex flex-wrap items-center gap-2">{end}</span>
            </>
          )}
        </div>
        <RemovableFilterChips chips={chips} onRemove={onRemoveChip} removeLabel={labels.removeFilter} label={labels.filters} />
      </div>
    )
  }
  return (
    <div className={cn('flex flex-col', className)}>
      <div className="flex items-center gap-2">
        <SearchBar
          value={search}
          onChange={onSearch}
          placeholder={placeholder ?? labels.searchList(listName)}
          aria-label={searchLabel}
          maxLength={maxLength}
          inputMode={inputMode}
          debounceMs={debounceMs}
          minChars={minChars}
          focusOnArrival={focusSearch}
          className="min-w-0 flex-1"
        />
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={count > 0 ? labels.filtersOn(count) : labels.filters}
          data-filters-on={count > 0 ? 'true' : 'false'}
          onClick={onOpenFilters}
          className={cn(
            'relative grid h-11 w-11 flex-none place-items-center rounded-xl border-0',
            count > 0
              ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'
              : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
            focusRing,
          )}
        >
          <SlidersHorizontal aria-hidden="true" strokeWidth={2.2} className="h-5 w-5" />
          {count > 0 && (
            <span
              aria-hidden="true"
              className="absolute -end-[5px] -top-1.25 h-4.5 min-w-4.5 rounded-[9px] bg-[rgb(var(--tint))] px-1.25 text-center text-2xs font-bold leading-4.5 tabular-nums text-[rgb(var(--background-secondary))] shadow-[0_0_0_2px_rgb(var(--background-primary))]"
            >
              {labels.number(count)}
            </span>
          )}
        </button>
      </div>
      <RemovableFilterChips
        chips={chips}
        onRemove={onRemoveChip}
        removeLabel={labels.removeFilter}
        label={labels.filters}
        className="-mx-4 px-4"
      />
    </div>
  )
}

export interface ListFilterEmptyProps {
  /** The list's name in running text, lower case and plural: "classes". */
  listName: string
  onClear: () => void
  className?: string
}

export function ListFilterEmpty({ listName, onClear, className }: ListFilterEmptyProps) {
  const labels = useHigLabels()
  return (
    <div role="status" className={cn('mx-8 mt-12 text-center', className)}>
      <p className="m-0 text-phone-body font-semibold leading-snug text-[rgb(var(--text-primary))]">{labels.noMatches(listName)}</p>
      <button
        type="button"
        onClick={onClear}
        className={cn('mt-3 h-11 rounded-[22px] border-0 bg-[rgb(var(--tint-soft))] px-4.5 text-phone-subhead font-semibold text-[rgb(var(--tint-ink))]', focusRing)}
      >
        {labels.clearFilters}
      </button>
    </div>
  )
}
