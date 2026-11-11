import { X } from 'lucide-react'
import { type ReactNode } from 'react'
import type { Table } from '@tanstack/react-table'
import { cn } from '../../utils'
import { ToolbarSearch } from './ToolbarSearch'
import { DataTableFacetedFilter } from './DataTableFacetedFilter'
import { DataTableViewOptions } from './DataTableViewOptions'
import { DataTableExport } from './DataTableExport'
import { DataTableMoreFilters } from './DataTableMoreFilters'
import { FilterSelect, type FilterSelectOption } from './FilterSelect'
import { DataTableFiltersSheet } from './DataTableFiltersSheet'
import { TablePresetTabs, type TablePreset } from './TablePresetTabs'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { DEFAULT_DATA_TABLE_LABELS } from './labels'
import type {
  DataTableDensity,
  DataTableExportOptions,
  DataTableLabels,
  FacetedFilterConfig,
} from './types'

interface DataTableToolbarProps<TData> {
  /**
   * TanStack table instance. Optional — without it the toolbar runs in
   * STANDALONE mode: the same responsive shell (controlled search · presets ·
   * primary/overflow filters · trailing extras · bulk-bar swap) for pages
   * whose one bar drives non-table views too (e.g. the classrooms cards⇄table
   * toggle). Table-coupled features (global-filter fallback, client faceted
   * filters, Clear-N, View/columns, built-in export) need the instance and
   * stay hidden without it.
   */
  table?: Table<TData>
  searchPlaceholder?: string
  facetedFilters?: FacetedFilterConfig[]
  /** Keep the first faceted filter inline and move the rest into "More filters". */
  foldFacets?: boolean
  enableColumnVisibility?: boolean
  toolbarStart?: ReactNode
  toolbarExtra?: ReactNode
  density?: DataTableDensity
  onDensityChange?: (next: DataTableDensity) => void
  enableDensityToggle?: boolean
  exportOptions?: DataTableExportOptions
  labels?: DataTableLabels
  /**
   * Status presets (handoff ③). Rendered as a single quiet FilterSelect
   * trigger — the always-mounted preset row is retired so the toolbar holds
   * one row at common widths. The preset whose value is '' or 'all' is the
   * cleared ("All") state.
   */
  presets?: TablePreset[]
  activePreset?: string
  onPresetChange?: (value: string) => void
  /** Facet label for the presets trigger (`<label> · All`). Default "Status". */
  presetsLabel?: string
  /** Bulk-action bar node; swaps in (same footprint) when `bulkActive`. */
  bulkBar?: ReactNode
  bulkActive?: boolean
  /**
   * Controlled search. When `onSearchChange` is provided the input is
   * controlled (server-side-filtered pages wire it to their store); otherwise
   * the input drives the table's global filter (client-side pages).
   */
  searchValue?: string
  onSearchChange?: (value: string) => void
  /** Primary facet control shown inline; folds into the overflow below @4xl. */
  primaryFilter?: ReactNode
  /**
   * How many filters `primaryFilter` currently applies (usually 0 or 1). The
   * toolbar can't see inside the node; this feeds the phone Filters badge.
   */
  primaryActiveCount?: number
  /** Clears the primary filter — the phone Filters sheet's "Clear all". */
  onPrimaryClear?: () => void
  /** Secondary controls the toolbar places in its OWN "More filters" overflow. */
  overflowFilters?: ReactNode
  overflowActiveCount?: number
  onOverflowClear?: () => void
  overflowLabel?: string
  overflowClearLabel?: string
  /** @deprecated Prefer `overflowFilters`; a pre-built popover is rendered inline. */
  moreFilters?: ReactNode
  /**
   * The table is showing phone cards: row density does nothing there, so
   * the View menu drops its density toggle.
   */
  cardMode?: boolean
}

export function DataTableToolbar<TData = unknown>({
  table,
  searchPlaceholder,
  facetedFilters,
  foldFacets,
  enableColumnVisibility,
  toolbarStart,
  toolbarExtra,
  density,
  onDensityChange,
  enableDensityToggle,
  exportOptions,
  labels,
  presets,
  activePreset,
  onPresetChange,
  presetsLabel,
  bulkBar,
  bulkActive,
  searchValue,
  onSearchChange,
  primaryFilter,
  primaryActiveCount,
  onPrimaryClear,
  overflowFilters,
  overflowActiveCount,
  onOverflowClear,
  overflowLabel,
  overflowClearLabel,
  moreFilters,
  cardMode,
}: DataTableToolbarProps<TData>) {
  const resolvedLabels = labels ?? DEFAULT_DATA_TABLE_LABELS
  // Read before the bulk early return (hook order).
  const isPhone = useIsPhone()

  // Bulk-action bar swaps in on selection with the same min-height footprint,
  // so there is no layout shift between the two states.
  if (bulkActive && bulkBar) {
    return <div className="min-h-9">{bulkBar}</div>
  }

  // Search can be controlled (server-side + standalone pages) or drive the
  // table's global filter (client-side pages).
  const controlledSearch = typeof onSearchChange === 'function'
  const globalFilter = table ? ((table.getState().globalFilter as string) ?? '') : ''
  const searchVal = controlledSearch ? (searchValue ?? '') : globalFilter
  const setSearch = (value: string) => {
    if (controlledSearch) {
      onSearchChange?.(value)
    } else if (table) {
      table.setGlobalFilter(value)
      table.setPageIndex(0)
    }
  }

  const activeFilterCount = table
    ? table.getState().columnFilters.length + (globalFilter ? 1 : 0)
    : 0
  const isFiltered = activeFilterCount > 0

  const handleClearAll = () => {
    if (!table) return
    table.resetColumnFilters()
    table.setGlobalFilter('')
    table.setPageIndex(0)
  }

  const showDensity = !!(enableDensityToggle && density && onDensityChange && !cardMode)
  const showView = !!table && (enableColumnVisibility || showDensity)
  const showRightCluster = showView || toolbarExtra || (exportOptions && table)

  // Status presets — the preset whose value is '' / 'all' is the cleared
  // ("All") state. Desktop folds them into one FilterSelect; phones get a
  // chip rail.
  const hasPresets = !!(presets && presets.length > 0 && activePreset != null && onPresetChange)
  const allPreset = hasPresets
    ? (presets!.find((p) => p.value === '' || p.value === 'all') ?? presets![0])
    : undefined

  // The toolbar owns ONE "More filters" overflow when there are secondary
  // controls and/or a primary filter that folds in on narrow widths. The
  // primary filter is rendered inline (@4xl+) AND inside the overflow panel
  // (< @4xl) — both are controlled and mirror the same state. The overflow
  // trigger stays hidden while everything it holds is shown inline.
  // With `foldFacets`, the first faceted filter stays inline; the rest move
  // into the overflow so the toolbar shows "one facet + More filters".
  const facets = facetedFilters ?? []
  const inlineFacets = foldFacets ? facets.slice(0, 1) : facets
  const overflowFacets = foldFacets ? facets.slice(1) : []
  const hasPrimary = !!primaryFilter
  const hasOverflowContent = !!overflowFilters || overflowFacets.length > 0
  const showOverflow = hasPrimary || hasOverflowContent
  // Trigger visibility: always when it permanently holds overflow content;
  // otherwise only below @4xl (when the folded primary appears in the panel).
  const overflowTriggerClass = hasOverflowContent ? '' : '@4xl:hidden'

  if (isPhone) {
    const renderFacet = (filter: FacetedFilterConfig) => {
      const column = table?.getColumn(filter.columnId)
      if (!column) return null
      return (
        <DataTableFacetedFilter
          key={filter.columnId}
          column={column}
          title={filter.title}
          options={filter.options}
          labels={resolvedLabels}
        />
      )
    }
    const hasSheetContent = hasPrimary || facets.length > 0 || !!overflowFilters
    const columnFilterCount = table ? table.getState().columnFilters.length : 0
    const sheetActiveCount =
      (primaryActiveCount ?? 0) + (overflowActiveCount ?? 0) + columnFilterCount
    const canClear = !!(onPrimaryClear || onOverflowClear || (table && columnFilterCount > 0))
    const handleClearSheet = () => {
      onPrimaryClear?.()
      onOverflowClear?.()
      if (table && columnFilterCount > 0) {
        table.resetColumnFilters()
        table.setPageIndex(0)
      }
    }
    const showTrailing = showView || !!toolbarExtra || !!(exportOptions && table)

    // Row 1: search (full width) + Filters. Row 2: preset chip rail + the
    // icon-only View / Export and the page's extras.
    return (
      <div className="flex flex-col gap-2" data-toolbar-layout="phone">
        <div className="flex min-w-0 items-center gap-2">
          {toolbarStart}
          {searchPlaceholder && (
            <ToolbarSearch
              className="min-w-0 max-w-none"
              value={searchVal}
              onChange={setSearch}
              onClear={() => setSearch('')}
              placeholder={searchPlaceholder}
              clearLabel={resolvedLabels.clearSearch}
            />
          )}
          {hasSheetContent && (
            <DataTableFiltersSheet
              activeCount={sheetActiveCount}
              onClearAll={canClear ? handleClearSheet : undefined}
              labels={resolvedLabels}
            >
              {primaryFilter}
              {facets.map(renderFacet)}
              {overflowFilters}
            </DataTableFiltersSheet>
          )}
          {/* Deprecated: pre-built popover passed inline (back-compat) */}
          {moreFilters}
        </div>

        {(hasPresets || showTrailing) && (
          <div className="flex min-w-0 items-center gap-2">
            {hasPresets && allPreset && presets && activePreset != null && onPresetChange ? (
              <TablePresetTabs
                variant="chips"
                className="min-w-0 flex-1"
                presets={presets}
                active={activePreset}
                onChange={onPresetChange}
                ariaLabel={presetsLabel ?? resolvedLabels.statusLabel ?? 'Status'}
              />
            ) : (
              <span className="flex-1" />
            )}
            {showTrailing && (
              <div className="flex flex-shrink-0 items-center gap-2">
                {showView && table && (
                  <DataTableViewOptions
                    table={table}
                    labels={resolvedLabels}
                    density={density}
                    onDensityChange={onDensityChange}
                    enableDensityToggle={showDensity}
                    iconOnly
                  />
                )}
                {exportOptions && table && (
                  <DataTableExport
                    table={table}
                    options={exportOptions}
                    labels={resolvedLabels}
                    iconOnly
                  />
                )}
                {toolbarExtra}
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="@container flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2">
      {/* Leading cluster — search · presets · primary facet · More filters */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
        {toolbarStart}

        {/* Unified search — fluid: absorbs slack, shrinks instead of wrapping */}
        {searchPlaceholder && (
          <ToolbarSearch
            value={searchVal}
            onChange={setSearch}
            onClear={() => setSearch('')}
            placeholder={searchPlaceholder}
            clearLabel={resolvedLabels.clearSearch}
          />
        )}

        {/* Status presets — folded into a single quiet FilterSelect. The
            preset whose value is '' / 'all' is the cleared state; picking any
            other calls onPresetChange with its value (single-select). */}
        {hasPresets && allPreset && presets && activePreset != null && onPresetChange
          ? (() => {
              const options: FilterSelectOption[] = presets
                .filter((p) => p !== allPreset)
                .map((p) => ({
                  value: p.value,
                  label: p.label,
                  count: p.count,
                  tone: p.tone,
                }))
              const totalCount = allPreset.count
              const facetTotal = resolvedLabels.facetTotal
              return (
                <FilterSelect
                  label={presetsLabel ?? resolvedLabels.statusLabel ?? 'Status'}
                  options={options}
                  value={activePreset === allPreset.value ? [] : [activePreset]}
                  onChange={(next) =>
                    onPresetChange(next.length > 0 ? next[0] : allPreset.value)
                  }
                  multiple={false}
                  hint={
                    totalCount != null && facetTotal ? facetTotal(totalCount) : undefined
                  }
                  labels={resolvedLabels}
                />
              )
            })()
          : null}

        {/* Primary facet — inline at @4xl+, folded into the overflow below */}
        {hasPrimary && <div className="hidden @4xl:flex items-center gap-2">{primaryFilter}</div>}

        {/* Client-side faceted filters (TanStack columns), shown inline */}
        {inlineFacets.map((filter) => {
          const column = table?.getColumn(filter.columnId)
          if (!column) return null
          return (
            <DataTableFacetedFilter
              key={filter.columnId}
              column={column}
              title={filter.title}
              options={filter.options}
              labels={resolvedLabels}
            />
          )
        })}

        {/* Toolbar-owned "More filters" overflow (single trigger) */}
        {showOverflow && (
          <div className={overflowTriggerClass}>
            <DataTableMoreFilters
              label={overflowLabel ?? resolvedLabels.moreFilters}
              clearLabel={overflowClearLabel ?? resolvedLabels.clearFilters}
              activeCount={overflowActiveCount ?? 0}
              onClear={onOverflowClear}
            >
              {/* Folded primary — only visible in the panel below @4xl */}
              {hasPrimary && <div className="flex @4xl:hidden">{primaryFilter}</div>}
              {/* Folded faceted filters (kept out of the inline row) */}
              {overflowFacets.map((filter) => {
                const column = table?.getColumn(filter.columnId)
                if (!column) return null
                return (
                  <DataTableFacetedFilter
                    key={filter.columnId}
                    column={column}
                    title={filter.title}
                    options={filter.options}
                    labels={resolvedLabels}
                  />
                )
              })}
              {overflowFilters}
            </DataTableMoreFilters>
          </div>
        )}

        {/* Deprecated: pre-built popover passed inline (back-compat) */}
        {moreFilters}

        {/* Clear (N) — client-side facet/search reset */}
        {isFiltered && (
          <button
            type="button"
            onClick={handleClearAll}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium',
              'text-[rgb(var(--text-secondary))] transition-colors hover:text-[rgb(var(--text-primary))]',
              'hover:bg-[rgb(var(--background-secondary))]',
            )}
          >
            <X className="h-3 w-3" />
            <span className="tabular-nums">{resolvedLabels.clearActiveFilters(activeFilterCount)}</span>
          </button>
        )}
      </div>

      {/* Trailing cluster — View (density + columns) · Export · consumer extras */}
      {showRightCluster && (
        <div className="ml-auto flex flex-shrink-0 items-center gap-2">
          {showView && table && (
            <DataTableViewOptions
              table={table}
              labels={resolvedLabels}
              density={density}
              onDensityChange={onDensityChange}
              enableDensityToggle={showDensity}
            />
          )}
          {exportOptions && table && (
            <DataTableExport table={table} options={exportOptions} labels={resolvedLabels} />
          )}
          {toolbarExtra}
        </div>
      )}
    </div>
  )
}
