/** Mirrors ServerPaginationConfig from @edforge/ui (not exported from package entry). */
export interface FinanceServerPaginationConfig {
  hasMore: boolean
  onLoadMore: () => void
  isFetching: boolean
  serverTotalHint?: number
  /** The last page load failed (see @edforge/ui ServerPaginationConfig.error). */
  error?: unknown
  /** The server stopped a search at its read budget (see @edforge/ui ServerPaginationConfig.partial). */
  partial?: boolean
}

export interface FinancePaginationControls {
  hasMore: boolean
  loadMore: () => void
  isFetchingNextPage: boolean
  /** Initial page load — surfaces as table isFetching overlay. */
  isLoading?: boolean
  /** The query's error, so automatic page loading stops instead of retrying. */
  error?: unknown
  /** useFinancePaginatedQuery.partial */
  partial?: boolean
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
      ...(controls.partial && { partial: true }),
    },
    isFetching,
  }
}
