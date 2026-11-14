/** Mirrors ServerPaginationConfig from @edforge/ui (not exported from package entry). */
export interface FinanceServerPaginationConfig {
  hasMore: boolean
  onLoadMore: () => void
  isFetching: boolean
  serverTotalHint?: number
  /** The last page load failed (see @edforge/ui ServerPaginationConfig.error). */
  error?: unknown
  /** TEMPORARY STOPGAP (shoaibrain/edforge#877): see @edforge/ui ServerPaginationConfig.searchAllPages. */
  searchAllPages?: { maxRows?: number; onSearchCleared?: () => void }
}

export interface FinancePaginationControls {
  hasMore: boolean
  loadMore: () => void
  isFetchingNextPage: boolean
  /** Initial page load — surfaces as table isFetching overlay. */
  isLoading?: boolean
  /** The query's error, so automatic page loading stops instead of retrying. */
  error?: unknown
  /** Trims the cached pages back to the first one (useFinancePaginatedQuery.resetToFirstPage). */
  resetToFirstPage?: () => void
  /**
   * TEMPORARY STOPGAP until server-side search (Phase 2, shoaibrain/edforge#877):
   * while the table's search box is non-empty, load every page (capped).
   */
  searchAllPages?: boolean
}

/**
 * Map finance infinite-query result → TanstackDataTable serverPagination props.
 */
export function buildServerPaginationProps(
  controls: FinancePaginationControls,
): { serverPagination: FinanceServerPaginationConfig; isFetching: boolean } {
  const isFetching = controls.isFetchingNextPage || !!controls.isLoading
  return {
    serverPagination: {
      hasMore: controls.hasMore,
      onLoadMore: controls.loadMore,
      isFetching,
      ...(controls.error != null && { error: controls.error }),
      ...(controls.searchAllPages && { searchAllPages: { onSearchCleared: controls.resetToFirstPage } }),
    },
    isFetching,
  }
}
