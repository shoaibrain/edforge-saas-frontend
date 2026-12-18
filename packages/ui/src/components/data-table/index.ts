// Hooks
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
  type ListSelection,
  type ListSelectionScope,
  type PageSelectionState,
  type UseListSelectionOptions,
} from './list-selection'
export { ListState, type ListStateProps } from './states'
export { listStateOf, type ListStateKind, type ListStateInput } from './states-model'
