// Core component
export { LegacyDataTable } from './DataTable'

// Sub-components
export { DataTableColumnHeader } from './DataTableColumnHeader'
export { DataTablePagination } from './DataTablePagination'
export { DataTableToolbar } from './DataTableToolbar'
export { ToolbarSearch, type ToolbarSearchProps } from './ToolbarSearch'
export { DataTableFacetedFilter } from './DataTableFacetedFilter'
export {
  FilterSelect,
  type FilterSelectProps,
  type FilterSelectOption,
} from './FilterSelect'
export { DataTableViewOptions } from './DataTableViewOptions'
export { DataTableRowActions } from './DataTableRowActions'
export { DataTableSkeleton } from './DataTableSkeleton'
export { DataTableEmpty } from './DataTableEmpty'
export { DataTableDensityToggle } from './DataTableDensityToggle'
export { DataTableExport } from './DataTableExport'
export { TablePresetTabs, type TablePreset, type TablePresetTabsProps } from './TablePresetTabs'
export { TableBulkBar, type TableBulkBarProps } from './TableBulkBar'
export { DataTableMoreFilters, type DataTableMoreFiltersProps } from './DataTableMoreFilters'
export {
  DEFAULT_DATA_TABLE_LABELS,
  resolveDataTableLabels,
} from './labels'

// Column helpers
export {
  createSelectColumn,
  createExpandColumn,
  createActionsColumn,
  type SelectColumnLabels,
} from './column-helpers'

// Hooks
export { useDataTable } from './hooks/useDataTable'
export {
  readPersistedTableState,
  usePersistTableState,
  clearPersistedTableState,
} from './hooks/useTablePersistence'
export {
  useServerSearch,
  normalizeServerSearch,
  lastPagePartial,
  SERVER_SEARCH_DEBOUNCE_MS,
  SERVER_SEARCH_MIN_CHARS,
  anySignal,
  type ServerSearch,
  type ServerSearchOptions,
} from './hooks/useServerSearch'

// Rows that are real links (#790 S6-05)
export { RowLink, ROW_LINK_ROW, ROW_LINK_CONTROL, type RowLinkProps } from './RowLink'
export { searchHref, isModifiedClick } from './row-href'

// ListSpec / FieldSpec (#790 S6-03)
export {
  LIST_PAGE_SIZES,
  LIST_DEFAULT_PAGE_SIZE,
  TABLET_HIDDEN,
  visibleFields,
  fieldColumns,
  cardSlots,
  cardRow,
  listSpecProblems,
  type ListSpec,
  type FieldSpec,
  type FieldColumn,
  type FieldPriority,
  type CardSlot,
  type CardSlots,
  type ListLayout,
  type ListSort,
} from './list-spec'
export {
  LIST_URL_KEYS,
  parseListSearch,
  listSearch,
  listQueryKey,
  parseListSort,
  listSortParam,
  useListUrlState,
  type ListQuery,
  type ListUrlOptions,
  type ListSearch,
  type ListPatch,
  type ListUrlState,
} from './list-url'
export {
  useListSelection,
  useSelectionLabels,
  type ListSelection,
  type ListSelectionScope,
  type PageSelectionState,
  type SelectionCheckboxLabels,
  type UseListSelectionOptions,
} from './list-selection'
export { ListState, type ListStateProps } from './states'
export { listStateOf, type ListStateKind, type ListStateInput } from './states-model'

// Types
export type {
  DataTableProps,
  DataTableEmptyStateConfig,
  DataTableColumnMeta,
  DataTableDensity,
  DataTableExportOptions,
  DataTableExportFormat,
  DataTableLabels,
  DataTableLabelsInput,
  FacetedFilterOption,
  FacetedFilterConfig,
  BulkAction,
  RowAction,
  PaginationConfig,
  ServerPaginationConfig,
} from './types'

// Re-export TanStack Table utilities for convenience
export { createColumnHelper } from '@tanstack/react-table'
export type { ColumnDef, Row, Table, CellContext, HeaderContext } from '@tanstack/react-table'
