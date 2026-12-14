import { useEffect } from 'react'
import { useInvoices } from './usePayments'

/**
 * Loads every page of a student's invoices before reporting ready, so
 * parent-portal totals never show a partial sum of only the first 50.
 */
export function useAllStudentInvoices(schoolId: string, studentId?: string) {
  const query = useInvoices(schoolId, { studentId })
  const { hasMore, isFetchingNextPage, error, loadMore } = query

  useEffect(() => {
    if (hasMore && !isFetchingNextPage && !error && loadMore) {
      loadMore()
    }
  }, [hasMore, isFetchingNextPage, error, loadMore])

  const incomplete = Boolean(hasMore)
  const draining = incomplete && !error

  return {
    ...query,
    data: incomplete ? undefined : query.data,
    isLoading: query.isLoading || draining,
    isDraining: draining,
    isPartialError: incomplete && Boolean(error),
  }
}
