/** The signed-in teacher's periods on one day. */
import { useEffect } from 'react'
import { useTimetableRange } from '../../../../hooks/useTimetableRange'

export function useMyDay(schoolId: string, date: string, enabled: boolean) {
  const range = useTimetableRange(schoolId, { from: date, to: date, scope: 'me' }, enabled)
  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = range
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isError) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, isError, fetchNextPage])
  return {
    items: range.items,
    loading: enabled && (range.isLoading || (!!hasNextPage && !isError)),
    failed: enabled && isError && (!range.data || !!hasNextPage),
    retry: () => void (hasNextPage ? fetchNextPage() : range.refetch()),
  }
}
