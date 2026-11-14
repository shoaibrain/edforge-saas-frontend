import { useCallback, useEffect, useRef, useState } from 'react'
import type { ServerPaginationConfig } from '../types'

/**
 * TEMPORARY STOPGAP (Sprint 11 Phase 0, shoaibrain/edforge#877), to be
 * replaced by server-side search in Phase 2. See
 * `ServerPaginationConfig.searchAllPages`.
 */
export const SEARCH_ALL_PAGES_DEFAULT_MAX_ROWS = 2000
/** Consecutive completed loads that add no rows before loading stops. */
export const SEARCH_ALL_PAGES_MAX_EMPTY_LOADS = 2

export type SearchAllPagesStatus =
  | { state: 'idle' }
  | { state: 'searching' }
  | { state: 'capped'; loadedRows: number }
  | { state: 'stopped'; reason: 'error' | 'noProgress'; loadedRows: number; retry: () => void }

export function useSearchAllPages(
  serverPagination: ServerPaginationConfig | undefined,
  searchText: string,
  data: readonly unknown[]
): SearchAllPagesStatus {
  const loadedRows = data.length
  const config = serverPagination?.searchAllPages
  const maxRows = config?.maxRows ?? SEARCH_ALL_PAGES_DEFAULT_MAX_ROWS
  const active = !!config && searchText.trim() !== ''
  const hasMore = !!serverPagination?.hasMore
  const isFetching = !!serverPagination?.isFetching
  const error = serverPagination?.error
  const shouldLoad = active && hasMore && loadedRows < maxRows

  const [stopped, setStopped] = useState<'error' | 'noProgress' | null>(null)
  // `data` is a new array whenever a page lands (even an empty one), which
  // also covers a fetch that started and finished inside one render batch.
  const pending = useRef<{ at: number; data: readonly unknown[]; started: boolean } | null>(null)
  const emptyLoads = useRef(0)
  const loadedExtraPages = useRef(false)

  const latest = useRef(serverPagination)
  latest.current = serverPagination

  // A new search term starts afresh.
  useEffect(() => {
    setStopped(null)
    emptyLoads.current = 0
    pending.current = null
  }, [searchText])

  // Clearing a search that loaded extra pages lets the caller trim its cache.
  useEffect(() => {
    if (active || !loadedExtraPages.current) return
    loadedExtraPages.current = false
    latest.current?.searchAllPages?.onSearchCleared?.()
  }, [active])

  useEffect(() => {
    const req = pending.current
    if (req) {
      if (isFetching) {
        req.started = true
        return
      }
      if (!req.started && req.data === data) return
      pending.current = null
      if (error) {
        setStopped('error')
        return
      }
      if (loadedRows <= req.at) {
        emptyLoads.current += 1
        if (emptyLoads.current >= SEARCH_ALL_PAGES_MAX_EMPTY_LOADS) {
          setStopped('noProgress')
          return
        }
      } else {
        emptyLoads.current = 0
      }
    }
    if (!shouldLoad || isFetching || stopped) return
    pending.current = { at: loadedRows, data, started: false }
    loadedExtraPages.current = true
    latest.current?.onLoadMore()
  }, [shouldLoad, isFetching, data, loadedRows, error, stopped])

  const retry = useCallback(() => {
    emptyLoads.current = 0
    setStopped(null)
  }, [])

  if (!active || !hasMore) return { state: 'idle' }
  if (loadedRows >= maxRows) return { state: 'capped', loadedRows }
  if (stopped) return { state: 'stopped', reason: stopped, loadedRows, retry }
  return { state: 'searching' }
}
