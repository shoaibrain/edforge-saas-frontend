/**
 * Test helper: a fake cursor-paged finance list hook (pages of 50, each load
 * lands on a timer like a fetch). Counts loadMore calls so a wiring test can
 * prove the TEMPORARY search-all-pages stopgap (#877) is switched on.
 */
import { useCallback, useState } from 'react'

export const PAGE = 50

export function makePagedListHook<T>(rows: T[], itemsKey: 'data' | 'items') {
  const stats = { loadMoreCalls: 0 }
  function usePagedList() {
    const [pages, setPages] = useState(1)
    const [fetching, setFetching] = useState(false)
    const hasMore = pages * PAGE < rows.length
    const loadMore = useCallback(() => {
      stats.loadMoreCalls += 1
      setFetching(true)
      setTimeout(() => {
        setPages((p) => p + 1)
        setFetching(false)
      }, 1)
    }, [])
    const loaded = rows.slice(0, pages * PAGE)
    return {
      [itemsKey]: loaded,
      isLoading: false,
      hasMore,
      loadMore,
      isFetchingNextPage: fetching,
      totalLoaded: loaded.length,
      error: null,
      refetch: () => {},
      resetToFirstPage: () => setPages(1),
    }
  }
  return { usePagedList, stats }
}
