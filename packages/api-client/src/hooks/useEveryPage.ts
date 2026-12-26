/** A list read to its end, one page after another, for a picker or for naming what another list points at. */
import { useEffect } from 'react'

interface Paged {
  hasMore: boolean
  loadingMore: boolean
  moreFailed: boolean
  loadMore: () => unknown
}

export function useEveryPage<L extends Paged>(list: L): L {
  const { hasMore, loadingMore, moreFailed, loadMore } = list
  useEffect(() => {
    if (hasMore && !loadingMore && !moreFailed) loadMore()
  }, [hasMore, loadingMore, moreFailed, loadMore])
  return list
}
