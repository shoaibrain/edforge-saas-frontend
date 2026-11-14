/**
 * useLedgerAudit — one subject's audit history (FIN-4.9), oldest first,
 * cursor-paginated. A 403 (not finance staff) is not retried.
 */

import { useInfiniteQuery } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import {
  getLedgerAudit,
  type LedgerAuditEntry,
  type LedgerAuditPage,
  type LedgerAuditSubjectType,
} from '../services/ledger-audit.service'

const DEFAULT_LIMIT = 50

export const ledgerAuditKeys = {
  all: ['finance', 'ledger-audit'] as const,
  subject: (schoolId: string, entityType: LedgerAuditSubjectType, entityId: string) =>
    [...ledgerAuditKeys.all, schoolId, entityType, entityId] as const,
}

function httpStatusOf(error: unknown): number | undefined {
  return (error as { response?: { status?: number } } | null)?.response?.status
}

export function useLedgerAudit(
  schoolId: string,
  entityType: LedgerAuditSubjectType,
  entityId: string,
  options: { enabled?: boolean; limit?: number } = {},
) {
  const limit = options.limit ?? DEFAULT_LIMIT
  const query = useInfiniteQuery<LedgerAuditPage, Error>({
    queryKey: ledgerAuditKeys.subject(schoolId, entityType, entityId),
    queryFn: ({ pageParam }) =>
      getLedgerAudit(schoolId, { entityType, entityId, limit, cursor: pageParam as string | undefined }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore && last.lastEvaluatedKey ? last.lastEvaluatedKey : undefined),
    enabled: (options.enabled ?? true) && !!schoolId && !!entityId,
    staleTime: 30_000,
    retry: (count, error) => {
      const status = httpStatusOf(error)
      if (status !== undefined && status >= 400 && status < 500) return false
      return count < 2
    },
  })

  const items = useMemo<LedgerAuditEntry[]>(
    () => query.data?.pages.flatMap((p) => p?.items ?? []) ?? [],
    [query.data],
  )
  const loadMore = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage()
  }, [query])

  return {
    items,
    isLoading: query.isLoading,
    isFetchingNextPage: query.isFetchingNextPage,
    hasMore: query.hasNextPage ?? false,
    loadMore,
    error: query.error ?? null,
    errorStatus: query.error ? httpStatusOf(query.error) : undefined,
    /** The last "Load more" failed; the pages already read stay on screen. */
    loadMoreFailed: query.isFetchNextPageError,
    refetch: query.refetch,
  }
}
