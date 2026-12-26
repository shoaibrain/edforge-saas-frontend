/**
 * Every member of staff at a school. The server answers 20 at a time unless
 * asked for more, and Today names who is away and who isn't in: a short list
 * would drop people without saying so. Loading until the last page is read.
 */
import { useEffect, useMemo } from 'react'
import { useStaffList } from '@edforge/api-client/hooks'

/** The most the server gives in one page. */
const PAGE = 100

export function useAllStaff(schoolId: string, { canRead }: { canRead: boolean }) {
  const list = useStaffList(schoolId, { limit: PAGE }, { canRead })
  const { hasMore, loadMore, loadingMore, moreFailed, state, rows, refetch } = list
  useEffect(() => {
    if (hasMore && !loadingMore && !moreFailed) loadMore()
  }, [hasMore, loadMore, loadingMore, moreFailed])
  const whole = moreFailed ? 'failed' as const : state === 'ready' && hasMore ? 'loading' as const : state
  const again = moreFailed ? loadMore : refetch
  return useMemo(() => ({ state: whole, rows, refetch: again }), [whole, rows, again])
}
