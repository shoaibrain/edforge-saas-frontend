import { useMemo, useState } from 'react'
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getExpandedRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  type SortingState,
  type ColumnFiltersState,
  type VisibilityState,
  type ExpandedState,
  type RowSelectionState,
  type ColumnDef,
  type OnChangeFn,
  type Row,
  type Table,
} from '@tanstack/react-table'
import type { DataTableDensity, PaginationConfig } from '../types'
import {
  readPersistedTableState,
  usePersistTableState,
  writePersistedTableState,
} from './useTablePersistence'

interface UseDataTableOptions<TData> {
  data: TData[]
  columns: ColumnDef<TData, unknown>[]
  getRowId?: (row: TData, index: number) => string

  // Features
  enableSorting?: boolean
  enableColumnFilters?: boolean
  enableRowSelection?: boolean | ((row: Row<TData>) => boolean)
  enableExpanding?: boolean
  enableFaceted?: boolean

  // Controlled state
  onSortingChange?: OnChangeFn<SortingState>
  rowSelection?: RowSelectionState
  onRowSelectionChange?: OnChangeFn<RowSelectionState>

  // Column visibility
  initialColumnVisibility?: VisibilityState

  // Pagination
  pagination?: PaginationConfig

  // Persistence + initial values
  tableId?: string
  /**
   * The table is given `serverPagination`. Its rows are then never filtered
   * on the client (`manualFiltering`): the server applies search and
   * filters, and filtering the loaded pages would hide rows the server has
   * not sent yet. Search text and column filters are neither restored nor
   * saved: restored on a later visit, they hide rows behind a filter the
   * operator did not just type.
   */
  serverPaginated?: boolean
  defaultSort?: SortingState
  initialDensity?: DataTableDensity
}

export interface UseDataTableResult<TData> {
  table: Table<TData>
  density: DataTableDensity
  setDensity: (next: DataTableDensity) => void
}

function columnHasSearchableValue<TData>(
  data: TData[],
  accessorFn: ((row: TData, index: number) => unknown) | undefined
): boolean {
  if (!accessorFn) return false
  for (let i = 0; i < data.length; i++) {
    const value = accessorFn(data[i], i)
    if (typeof value === 'string' || typeof value === 'number') return true
  }
  return false
}

export function useDataTable<TData>(
  options: UseDataTableOptions<TData>
): UseDataTableResult<TData> {
  const {
    data,
    columns,
    getRowId,
    enableSorting = false,
    enableColumnFilters = false,
    enableRowSelection = false,
    enableExpanding = false,
    enableFaceted = false,
    onSortingChange: controlledOnSortingChange,
    rowSelection: controlledRowSelection,
    onRowSelectionChange: controlledOnRowSelectionChange,
    initialColumnVisibility = {},
    pagination,
    tableId,
    serverPaginated = false,
    defaultSort,
    initialDensity = 'comfortable',
  } = options

  // Read persisted state once on mount. We deliberately drop changes if the
  // tableId changes mid-life (very rare; would mean the same component is
  // being repurposed for a different table).
  const persisted = useMemo(
    () => {
      const state = readPersistedTableState(tableId)
      // Migration: drop a search or filter saved before server tables stopped saving them.
      if (serverPaginated && tableId && state && (state.globalFilter !== undefined || state.columnFilters !== undefined)) {
        const rest = { ...state }
        delete rest.globalFilter
        delete rest.columnFilters
        writePersistedTableState(tableId, rest)
        return rest
      }
      return state
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once per tableId, as before
    [tableId]
  )

  const [sorting, setSorting] = useState<SortingState>(
    persisted?.sorting ?? defaultSort ?? []
  )
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>(
    persisted?.columnFilters ?? []
  )
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(
    persisted?.columnVisibility ?? initialColumnVisibility
  )
  const [expanded, setExpanded] = useState<ExpandedState>({})
  // Search text is controlled here so it can persist per tableId (survives
  // reload / route re-entry) alongside the column filters. Server-paginated
  // tables never restore it (see `serverPaginated`).
  const [globalFilter, setGlobalFilter] = useState<string>(
    persisted?.globalFilter ?? ''
  )
  const [density, setDensity] = useState<DataTableDensity>(
    persisted?.density ?? initialDensity
  )

  // Internal row selection state (used when not controlled)
  const [internalRowSelection, setInternalRowSelection] =
    useState<RowSelectionState>({})

  const rowSelection = controlledRowSelection ?? internalRowSelection
  const onRowSelectionChange =
    controlledOnRowSelectionChange ?? setInternalRowSelection

  const initialPageSize =
    persisted?.pageSize ?? pagination?.pageSize ?? 20

  const [pageState, setPageState] = useState<{ pageIndex: number; pageSize: number }>(
    () => ({ pageIndex: 0, pageSize: initialPageSize })
  )

  const table = useReactTable<TData>({
    data,
    columns,
    getRowId,
    defaultColumn: { size: 200, minSize: 80 },
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
      expanded,
      globalFilter,
      ...(pagination && { pagination: pageState }),
    },
    onGlobalFilterChange: (updater) => {
      setGlobalFilter((prev) =>
        typeof updater === 'function' ? (updater(prev) as string) : (updater as string)
      )
      // Searching snaps back to the first page, matching column-filter changes.
      if (pagination) {
        setPageState((p) => ({ ...p, pageIndex: 0 }))
      }
    },
    onSortingChange: controlledOnSortingChange ?? setSorting,
    onColumnFiltersChange: (updater) => {
      // Filter/search changes always snap pagination back to the first page;
      // sorting and selection are deliberately left alone.
      setColumnFilters((prev) =>
        typeof updater === 'function' ? updater(prev) : updater
      )
      if (pagination) {
        setPageState((p) => ({ ...p, pageIndex: 0 }))
      }
    },
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange,
    onExpandedChange: setExpanded,
    ...(pagination && {
      onPaginationChange: (updater) => {
        setPageState((prev) =>
          typeof updater === 'function' ? updater(prev) : updater
        )
      },
    }),

    // Row models
    getCoreRowModel: getCoreRowModel(),
    ...(enableSorting && { getSortedRowModel: getSortedRowModel() }),
    ...(enableColumnFilters && {
      getFilteredRowModel: getFilteredRowModel(),
    }),
    ...(enableFaceted && {
      getFacetedRowModel: getFacetedRowModel(),
      getFacetedUniqueValues: getFacetedUniqueValues(),
    }),
    ...(pagination && { getPaginationRowModel: getPaginationRowModel() }),
    ...(enableExpanding && { getExpandedRowModel: getExpandedRowModel() }),

    // Feature flags
    manualFiltering: serverPaginated,
    enableSorting,
    enableColumnFilters,
    enableRowSelection,
    enableExpanding,
    // When using renderSubComponent (no subRows), always allow expand
    ...(enableExpanding && { getRowCanExpand: () => true }),
    enableMultiRowSelection: true,

    // Issue #356 — TanStack defaults autoResetPageIndex to true whenever a
    // pagination row model is present, so appending rows to `data` snaps the
    // operator back to page 1 through the very setter this hook uses to hold
    // the page. On a server-paginated table that fires exactly when the next
    // page lands: the operator presses Next at the end of the loaded rows and
    // is returned to row 1. The reset is queued, so it also lands after the
    // pagination bar has moved the page and silently undoes it.
    //
    // Verified in the browser rather than in jsdom: a row ticked before the
    // boundary press was still selected afterwards, so neither the route nor
    // the table had remounted and the page index had genuinely been reset.
    // Under `rerender` in a test the queued reset does not fire, which is why
    // no unit test caught this.
    //
    // Every reset we actually want is already explicit above — search and
    // column filters both snap to page 0 — so the automatic one is redundant
    // as well as wrong.
    autoResetPageIndex: false,

    // Pagination defaults (used when state.pagination is absent)
    initialState: {
      pagination: {
        pageSize: initialPageSize,
        pageIndex: 0,
      },
    },

    // Global filter for search
    enableGlobalFilter: true,
    // TanStack's default decides from the FIRST loaded row only: if that row's
    // value is empty (a previous-balance payment has no studentName), the
    // column drops out of search for every row. Any loaded string/number
    // value makes the column searchable.
    getColumnCanGlobalFilter: (column) => columnHasSearchableValue(data, column.accessorFn),
  })

  // Debounced write of the slice of state we care to persist.
  usePersistTableState(tableId, {
    density,
    columnVisibility,
    pageSize: pageState.pageSize,
    sorting,
    ...(serverPaginated ? {} : { columnFilters, globalFilter }),
  })

  return { table, density, setDensity }
}
