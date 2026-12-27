/**
 * Every staff member of the school, for a picker or for naming a crew. The server takes at most
 * 100 a page and refuses a larger ask, so the pages are read one after another.
 */
import { useEffect } from 'react'
import { useStaffList } from '@edforge/api-client/hooks'

export function useAllStaff(schoolId: string | null, options?: { canRead?: boolean }) {
  const list = useStaffList(schoolId, { limit: 100 }, options)
  const { hasMore, loadingMore, moreFailed, loadMore } = list
  useEffect(() => {
    if (hasMore && !loadingMore && !moreFailed) loadMore()
  }, [hasMore, loadingMore, moreFailed, loadMore])
  return list
}
