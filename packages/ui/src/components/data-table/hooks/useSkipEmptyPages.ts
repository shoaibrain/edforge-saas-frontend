import { useEffect, useRef } from 'react'
import type { ServerPaginationConfig } from '../types'

/** Empty server pages (with hasMore) loaded automatically before the operator must press Next. */
export const SKIP_EMPTY_PAGES_MAX = 3

/**
 * A server that filters after its read limit can return `{ items: [], hasMore: true }`.
 * When nothing is loaded yet, load the next page automatically, up to
 * SKIP_EMPTY_PAGES_MAX times; the footer keeps Next available after that.
 * A `partial` page (the server's search budget ran out) is left to the
 * operator's "Continue searching".
 */
export function useSkipEmptyPages(
  serverPagination: ServerPaginationConfig | undefined,
  data: readonly unknown[]
): void {
  const loadedRows = data.length
  const attempts = useRef(0)
  const latest = useRef(serverPagination)
  latest.current = serverPagination

  const want = loadedRows === 0 && !serverPagination?.partial && !!serverPagination?.hasMore && !serverPagination?.error
  const isFetching = !!serverPagination?.isFetching

  useEffect(() => {
    if (loadedRows > 0) {
      attempts.current = 0
      return
    }
    if (!want || isFetching || attempts.current >= SKIP_EMPTY_PAGES_MAX) return
    attempts.current += 1
    latest.current?.onLoadMore()
    // `data` changes identity when a page lands, empty or not.
  }, [want, isFetching, data, loadedRows])
}
