/**
 * usePaginatedQuery Hook
 * 
 * Wraps TanStack Query's useInfiniteQuery for cursor-based pagination
 * with "Load More" pattern (not page numbers).
 */

import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { i18n } from '@edforge/i18n'
import { isCode } from '@edforge/api-client/errors'
import { useMemo, useCallback } from 'react'

export interface PaginatedResponse<T> {
  items: T[]
  lastEvaluatedKey?: string
  hasMore: boolean
}

export interface UsePaginatedQueryOptions<T> {
  queryKey: unknown[]
  queryFn: (params: { limit: number; cursor?: string }) => Promise<PaginatedResponse<T>>
  limit?: number
  enabled?: boolean
  staleTime?: number
}

export interface UsePaginatedQueryResult<T> {
  items: T[]
  isLoading: boolean
  isFetchingNextPage: boolean
  hasMore: boolean
  loadMore: () => void
  error: Error | null
  refetch: () => void
  totalLoaded: number
}

export function usePaginatedQuery<T>({
  queryKey,
  queryFn,
  limit = 20,
  enabled = true,
  staleTime = 30000,
}: UsePaginatedQueryOptions<T>): UsePaginatedQueryResult<T> {
  const queryClient = useQueryClient()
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
    queryFn: async ({ pageParam }): Promise<PaginatedResponse<T>> => {
      const result = await withCursorReset(pageParam, () => queryFn({ limit, cursor: pageParam as string | undefined }))
      // Ensure result has expected shape
      return {
        items: result?.items ?? [],
        hasMore: result?.hasMore ?? false,
        lastEvaluatedKey: result?.lastEvaluatedKey,
      }
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage: PaginatedResponse<T> | undefined) => {
      // Defensive check - lastPage might be undefined in some edge cases
      if (!lastPage) return undefined
      if (lastPage.hasMore && lastPage.lastEvaluatedKey) {
        return lastPage.lastEvaluatedKey
      }
      return undefined
    },
    enabled,
    staleTime,
  })

  const items = useMemo(() => {
    if (!query.data?.pages) return []
    return query.data.pages.flatMap((page) => page?.items ?? [])
  }, [query.data])

  const loadMore = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) {
      query.fetchNextPage()
    }
  }, [query])

  return {
    items,
    isLoading: query.isLoading,
    isFetchingNextPage: query.isFetchingNextPage,
    hasMore: query.hasNextPage ?? false,
    loadMore,
    error: query.error ?? null,
    refetch: query.refetch,
    totalLoaded: items.length,
  }
}
