/**
 * useFinancePaginatedQuery — cursor-based infinite list for finance APIs.
 * Adapted from apps/shell/src/hooks/usePaginatedQuery.ts (do not import from shell).
 */

import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { i18n } from '@edforge/i18n'
import { isCode } from '@edforge/api-client/errors'
import { keepWhileSearching } from '@edforge/api-client/keep-while-searching'
import { useReadPastEmpty } from '@edforge/api-client/read-past-empty'
import { useSettledTerm } from '@edforge/api-client/settled-term'
import { useMemo, useCallback } from 'react'
import type { FinancePaginatedResponse } from '../types/pagination'
import { flattenFinancePages } from '../utils/flatten-finance-pages'

export interface UseFinancePaginatedQueryOptions<T, TFilters = Record<string, unknown>> {
  queryKey: readonly unknown[]
  queryFn: (params: TFilters & { limit: number; cursor?: string }) => Promise<FinancePaginatedResponse<T>>
  filters?: TFilters
  limit?: number
  enabled?: boolean
  staleTime?: number
}

export interface UseFinancePaginatedQueryResult<T> {
  items: T[]
  isLoading: boolean
  isFetchingNextPage: boolean
  hasMore: boolean
  loadMore: () => void
  error: Error | null
  refetch: () => void
  totalLoaded: number
  /** When the pages shown were read (ms); undefined before the first read. */
  updatedAt?: number
  /** The last page read stopped at the server's search budget (see FinancePaginatedResponse.partial). */
  partial: boolean
  /** A new search is loading: the rows shown are still the last answer's. */
  isSettling: boolean
  /** The first page as the server sent it, for list-level fields such as a summary. */
  firstPage?: FinancePaginatedResponse<T>
}

export function useFinancePaginatedQuery<T, TFilters = Record<string, unknown>>({
  queryKey: typedKey,
  queryFn,
  filters: typed = {} as TFilters,
  limit = 50,
  enabled: wanted = true,
  staleTime = 30_000,
}: UseFinancePaginatedQueryOptions<T, TFilters>): UseFinancePaginatedQueryResult<T> {
  const queryClient = useQueryClient()
  // Whatever box fed the filters, the server hears the words after a pause.
  const { term, pending } = useSettledTerm((typed as { search?: string } | undefined)?.search)
  const settle = <P,>(part: P): P => (part && typeof part === 'object' && 'search' in part ? { ...part, search: term || undefined } : part)
  const queryKey = typedKey.map(settle)
  const filters = settle(typed)
  const enabled = wanted && !(pending && !term)
  /** A cursor the server no longer accepts (INVALID_CURSOR): start the list again from page one. */
  const withCursorReset = async <R,>(pageParam: unknown, load: () => Promise<R>): Promise<R> => {
    try {
      return await load()
    } catch (err) {
      if (pageParam && isCode(err, 'INVALID_CURSOR')) {
        toast.info(i18n.t('common:list.cursorReset'), { id: 'cursor-reset' })
        queueMicrotask(() => void queryClient.resetQueries({ queryKey, exact: true }))
      }
      throw err
    }
  }
  const query = useInfiniteQuery({
    queryKey,
    queryFn: async ({ pageParam }) =>
      withCursorReset(pageParam, () =>
        queryFn({
          ...filters,
          limit,
          cursor: pageParam as string | undefined,
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => {
      if (lastPage.hasMore && lastPage.lastEvaluatedKey) {
        return lastPage.lastEvaluatedKey
      }
      return undefined
    },
    enabled,
    staleTime,
    placeholderData: keepWhileSearching(queryKey),
  })

  const items = useMemo(
    () => flattenFinancePages(query.data),
    [query.data],
  )

  const reading = useReadPastEmpty(query)

  const loadMore = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage()
    }
  }, [query])

  // Offline, a first read waits instead of failing: without this it looks like an empty list, and money owed reads as nothing owed.
  const unread = query.data === undefined && query.fetchStatus === 'paused'

  return {
    items,
    isLoading: query.isLoading || (wanted && pending && query.data === undefined) || (reading && items.length === 0),
    isFetchingNextPage: query.isFetchingNextPage,
    // The last answer's next page belongs to the last search.
    hasMore: !pending && !query.isPlaceholderData && (query.hasNextPage ?? false),
    isSettling: pending || query.isPlaceholderData,
    loadMore,
    error: query.error ?? (unread ? new Error(i18n.t('common:states.load.body')) : null),
    refetch: query.refetch,
    totalLoaded: items.length,
    updatedAt: query.dataUpdatedAt || undefined,
    partial: query.data?.pages.at(-1)?.partial === true,
    firstPage: query.data?.pages[0],
  }
}
