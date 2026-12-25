import { useEffect, useMemo } from 'react'
import type { KindPages, ReadState } from '@edforge/api-client/hooks'

/**
 * A list read to its last page. It stays 'loading' until then, and a page that
 * doesn't come is 'failed': part of a list would leave people out unsaid.
 */
export function useAllRows<Row>({ state, rows, hasMore, loadingMore, moreFailed, loadMore, refetch }: KindPages<Row>): { state: ReadState; rows: Row[]; refetch: () => void } {
  useEffect(() => {
    if (hasMore && !loadingMore && !moreFailed) loadMore()
  }, [hasMore, loadingMore, moreFailed, loadMore])
  return useMemo(
    () => ({
      state: moreFailed ? 'failed' : state === 'ready' && hasMore ? 'loading' : state,
      rows,
      refetch: moreFailed ? loadMore : refetch,
    }),
    [state, rows, hasMore, moreFailed, loadMore, refetch],
  )
}
