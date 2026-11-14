import { useEffect, useRef } from 'react'
import type { ServerPaginationConfig } from '../types'

/**
 * TEMPORARY STOPGAP (Sprint 11 Phase 0, shoaibrain/edforge#877), to be
 * replaced by server-side search in Phase 2. See
 * `ServerPaginationConfig.searchAllPages`.
 */
export const SEARCH_ALL_PAGES_DEFAULT_MAX_ROWS = 2000

export type SearchAllPagesStatus =
  | { state: 'idle' }
  | { state: 'searching' }
  | { state: 'capped'; loadedRows: number }

export function useSearchAllPages(
  serverPagination: ServerPaginationConfig | undefined,
  searchText: string,
  loadedRows: number
): SearchAllPagesStatus {
  const config = serverPagination?.searchAllPages
  const maxRows = config?.maxRows ?? SEARCH_ALL_PAGES_DEFAULT_MAX_ROWS
  const active = !!config && searchText.trim() !== ''
  const hasMore = !!serverPagination?.hasMore
  const isFetching = !!serverPagination?.isFetching
  const shouldLoad = active && hasMore && loadedRows < maxRows

  const onLoadMore = useRef(serverPagination?.onLoadMore)
  onLoadMore.current = serverPagination?.onLoadMore

  // Runs once per landed page: `isFetching` flips back to false (also when the
  // server returns an empty page with hasMore) or `loadedRows` grows.
  useEffect(() => {
    if (shouldLoad && !isFetching) onLoadMore.current?.()
  }, [shouldLoad, isFetching, loadedRows])

  if (!active || !hasMore) return { state: 'idle' }
  if (loadedRows >= maxRows) return { state: 'capped', loadedRows }
  return { state: 'searching' }
}
