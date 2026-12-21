/**
 * The audit trails page by page. A filtered page can come back short, or
 * empty, while older matches remain, so empty pages are followed on a few at
 * a time and the rest is left to "Show older".
 */

import { useEffect } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import type { FinanceAuditQuery } from '@edforge/finance-services'
import { readApiError } from '@edforge/api-client/errors'
import { listAcademicAudit, listFinanceAudit, listPeopleAudit, type ScopedPeopleAuditQueryDto } from '@/services/audit.service'
import type { AcademicAuditQueryDto } from '@/types/wave1'

const AUDIT_PAGE_LIMIT = 25
/** Empty pages followed in a row before waiting for "Show older" (and again after each press). */
export const AUDIT_EMPTY_PAGES_FOLLOWED = 4

export type PeopleAuditFilters = Omit<ScopedPeopleAuditQueryDto, 'limit' | 'cursor'>
export type AcademicAuditFilters = Omit<AcademicAuditQueryDto, 'limit' | 'cursor'>
export type FinanceAuditFilters = Omit<FinanceAuditQuery, 'limit' | 'cursor'>

export const auditKeys = {
  all: ['audit'] as const,
  people: (filters: PeopleAuditFilters) => [...auditKeys.all, 'people', filters] as const,
  academics: (filters: AcademicAuditFilters) => [...auditKeys.all, 'academics', filters] as const,
  finance: (filters: FinanceAuditFilters) => [...auditKeys.all, 'finance', filters] as const,
}

/** A refusal or a bad request will not change on a retry; a dropped connection or a 5xx may. */
function retryTransient(failures: number, err: unknown): boolean {
  const status = readApiError(err).status
  return failures < 1 && (status === undefined || status >= 500)
}

export function usePeopleAudit(filters: PeopleAuditFilters, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: auditKeys.people(filters),
    queryFn: ({ pageParam }) => listPeopleAudit({ ...filters, limit: AUDIT_PAGE_LIMIT, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.lastEvaluatedKey : undefined),
    enabled,
    staleTime: 30 * 1000,
    retry: retryTransient,
  })
}

export function useAcademicAudit(filters: AcademicAuditFilters, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: auditKeys.academics(filters),
    queryFn: ({ pageParam }) => listAcademicAudit({ ...filters, limit: AUDIT_PAGE_LIMIT, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore || last.partial ? last.lastEvaluatedKey : undefined),
    enabled,
    staleTime: 30 * 1000,
    retry: retryTransient,
  })
}

export function useFinanceAudit(filters: FinanceAuditFilters, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: auditKeys.finance(filters),
    queryFn: ({ pageParam }) => listFinanceAudit({ ...filters, limit: AUDIT_PAGE_LIMIT, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.lastEvaluatedKey : undefined),
    enabled,
    staleTime: 30 * 1000,
    retry: retryTransient,
  })
}

interface PagedQuery {
  data?: { pages: ReadonlyArray<{ items: readonly unknown[] }> }
  hasNextPage: boolean
  isFetchingNextPage: boolean
  isFetchNextPageError: boolean
  fetchNextPage: () => Promise<unknown>
}

/** One audit source as the Activity page reads it. */
export interface AuditQuery extends PagedQuery {
  error: unknown
  isPending: boolean
  isError: boolean
  refetch: () => Promise<unknown>
}

/** Follows empty pages on; returns how many empty pages ended the read so far. */
export function useFollowEmptyPages(query: PagedQuery): number {
  const { data, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query
  const pages = data?.pages ?? []
  let trailingEmpty = 0
  for (let i = pages.length - 1; i >= 0 && pages[i].items.length === 0; i--) trailingEmpty++
  const follow = trailingEmpty % AUDIT_EMPTY_PAGES_FOLLOWED !== 0 && hasNextPage && !isFetchingNextPage && !isFetchNextPageError
  useEffect(() => {
    if (follow) void fetchNextPage()
  }, [follow, pages.length, fetchNextPage])
  return trailingEmpty
}
