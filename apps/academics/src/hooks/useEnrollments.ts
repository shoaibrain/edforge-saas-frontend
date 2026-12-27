/**
 * useEnrollments Hooks
 *
 * React Query hooks for enrollment management, withdrawal, and transfer.
 */

import { useEffect, useMemo } from 'react'
import {
  useQuery,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import {
  getEnrollmentSummary,
  transferStudent,
  markNoShow,
  reEnrollStudent,
  getMovements,
  type EnrollmentFilterParams,
  type TransferStudentParams,
  type MarkNoShowBody,
  withdrawStudent,
  type WithdrawStudentParams,
} from '../services/academics.service'
import type { EnrollmentSummaryResponse } from '../services/academics.service'
import type { EnrollmentResponseDto } from '@aibrains/shared-types'
import type { MovementsResponse, ReEnrollStudentBody, StudentMovement } from '../types/wave1'

// ============================================================================
// QUERY KEYS
// ============================================================================

export const enrollmentKeys = {
  all: ['enrollments'] as const,
  lists: () => [...enrollmentKeys.all, 'list'] as const,
  list: (schoolId: string, yearId: string, filters?: EnrollmentFilterParams) =>
    [...enrollmentKeys.lists(), schoolId, yearId, filters] as const,
  summaries: () => [...enrollmentKeys.all, 'summary'] as const,
  summary: (schoolId: string, yearId: string) =>
    [...enrollmentKeys.summaries(), schoolId, yearId] as const,
  movements: (schoolId: string, from: string, to: string) => [...enrollmentKeys.all, 'movements', schoolId, from, to] as const,
}

// ============================================================================
// ENROLLMENT SUMMARY
// ============================================================================

interface UseEnrollmentSummaryOptions {
  schoolId: string
  yearId: string
  enabled?: boolean
}

export function useEnrollmentSummary({
  schoolId,
  yearId,
  enabled = true,
}: UseEnrollmentSummaryOptions) {
  return useQuery<EnrollmentSummaryResponse, Error>({
    queryKey: enrollmentKeys.summary(schoolId, yearId),
    queryFn: () => getEnrollmentSummary(schoolId, yearId),
    enabled: enabled && !!schoolId && !!yearId,
    staleTime: 2 * 60 * 1000,
  })
}

// ============================================================================
// WITHDRAW STUDENT
// ============================================================================

// ============================================================================
// RE-ENROLL A RETURNING STUDENT
// ============================================================================

/** A student who left comes back on the same record. Refusals are the caller's to show. */
export function useReEnrollStudent() {
  const queryClient = useQueryClient()
  return useMutation<EnrollmentResponseDto, Error, { schoolId: string; yearId: string; studentId: string; body: ReEnrollStudentBody }>({
    mutationFn: ({ schoolId, yearId, studentId, body }) => reEnrollStudent(schoolId, yearId, studentId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.all })
      queryClient.invalidateQueries({ queryKey: ['students'] })
    },
  })
}

// ============================================================================
// MOVEMENTS
// ============================================================================

/** Every entry and exit between two dates (every page), with the server's counts for the range. */
export function useMovements(schoolId: string, from: string, to: string, enabled = true) {
  const query = useInfiniteQuery<MovementsResponse, Error>({
    queryKey: enrollmentKeys.movements(schoolId, from, to),
    queryFn: ({ pageParam }) => getMovements(schoolId, { from, to, cursor: pageParam as string | undefined }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.lastEvaluatedKey : undefined),
    enabled: enabled && !!schoolId && !!from && !!to,
    staleTime: 60 * 1000,
    retry: false,
  })
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, query.data?.pages.length])
  const items = useMemo<StudentMovement[]>(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data])
  return { items, counts: query.data?.pages[0]?.counts ?? null, isLoading: query.isLoading || !!hasNextPage, error: query.error }
}

// ============================================================================
// TRANSFER STUDENT
// ============================================================================

export function useTransferStudent() {
  const queryClient = useQueryClient()
  return useMutation<
    EnrollmentResponseDto,
    Error,
    { schoolId: string; yearId: string; studentId: string; data: TransferStudentParams }
  >({
    mutationFn: ({ schoolId, yearId, studentId, data }) => transferStudent(schoolId, yearId, studentId, data),
    onSuccess: () => {
      // An exit ends the student's classroom memberships too: rosters and seat counts change.
      queryClient.invalidateQueries({ queryKey: ['sections'] })
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.all })
      queryClient.invalidateQueries({ queryKey: ['students'] })
    },
  })
}

// ============================================================================
// CHANGE GRADE
// ============================================================================

// ============================================================================
// MARK NO-SHOW
// ============================================================================

/** A student leaves the school: the server ends their enrollment and class places for the year. */
export function useWithdrawStudent() {
  const queryClient = useQueryClient()
  return useMutation<void, Error, { schoolId: string; yearId: string; studentId: string; body: WithdrawStudentParams }>({
    mutationFn: ({ schoolId, yearId, studentId, body }) => withdrawStudent(schoolId, yearId, studentId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sections'] })
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.all })
      queryClient.invalidateQueries({ queryKey: ['students'] })
    },
  })
}

export function useMarkNoShow() {
  const queryClient = useQueryClient()
  return useMutation<
    EnrollmentResponseDto,
    Error,
    { schoolId: string; yearId: string; studentId: string; body: MarkNoShowBody }
  >({
    mutationFn: ({ schoolId, yearId, studentId, body }) => markNoShow(schoolId, yearId, studentId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sections'] })
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.all })
      queryClient.invalidateQueries({ queryKey: ['students'] })
    },
  })
}
