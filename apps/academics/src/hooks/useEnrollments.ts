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
  type InfiniteData,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  getEnrollments,
  getEnrollmentSummary,
  withdrawStudent,
  transferStudent,
  markNoShow,
  updateStudentEnrollment,
  closeAcademicYearEnrollments,
  reEnrollStudent,
  getMovements,
  parseApiError,
  type EnrollmentListResponse,
  type EnrollmentSummaryResponse,
  type EnrollmentFilterParams,
  type WithdrawStudentParams,
  type TransferStudentParams,
  type EnrollmentResponseDto,
} from '../services/academics.service'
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
// LIST ENROLLMENTS (INFINITE QUERY)
// ============================================================================

interface UseEnrollmentsOptions {
  schoolId: string
  yearId: string
  filters?: EnrollmentFilterParams
  limit?: number
  enabled?: boolean
}

export function useEnrollments({
  schoolId,
  yearId,
  filters = {},
  limit = 50,
  enabled = true,
}: UseEnrollmentsOptions) {
  return useInfiniteQuery<EnrollmentListResponse, Error>({
    queryKey: enrollmentKeys.list(schoolId, yearId, filters),
    queryFn: async ({ pageParam }) => {
      return getEnrollments(schoolId, yearId, {
        ...filters,
        limit,
        cursor: pageParam as string | undefined,
      })
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => {
      return lastPage.hasMore ? lastPage.lastEvaluatedKey : undefined
    },
    enabled: enabled && !!schoolId && !!yearId,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

/**
 * Helper to flatten paginated enrollment data
 */
export function flattenEnrollmentPages(
  data: InfiniteData<EnrollmentListResponse> | undefined
): EnrollmentResponseDto[] {
  if (!data) return []
  return data.pages.flatMap((page) => page.items)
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

export function useWithdrawStudent() {
  const queryClient = useQueryClient()

  return useMutation<
    void,
    Error,
    { schoolId: string; yearId: string; studentId: string; data: WithdrawStudentParams }
  >({
    mutationFn: ({ schoolId, yearId, studentId, data }) =>
      withdrawStudent(schoolId, yearId, studentId, data),
    onSuccess: (_, variables) => {
      // An exit ends the student's classroom memberships too: rosters and seat counts change.
      queryClient.invalidateQueries({ queryKey: ['sections'] })
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.lists() })
      queryClient.invalidateQueries({
        queryKey: enrollmentKeys.summary(variables.schoolId, variables.yearId),
      })
      queryClient.invalidateQueries({ queryKey: ['students'] })
      toast.success('Student withdrawn successfully')
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      toast.error(parsed.message)
    },
  })
}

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
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])
  const items = useMemo<StudentMovement[]>(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data])
  return { items, counts: query.data?.pages[0]?.counts ?? null, isLoading: query.isLoading || !!hasNextPage, error: query.error }
}

// ============================================================================
// TRANSFER STUDENT
// ============================================================================

export function useTransferStudent() {
  const queryClient = useQueryClient()

  return useMutation<
    void,
    Error,
    { schoolId: string; yearId: string; studentId: string; data: TransferStudentParams }
  >({
    mutationFn: ({ schoolId, yearId, studentId, data }) =>
      transferStudent(schoolId, yearId, studentId, data),
    onSuccess: (_, variables) => {
      // An exit ends the student's classroom memberships too: rosters and seat counts change.
      queryClient.invalidateQueries({ queryKey: ['sections'] })
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.lists() })
      queryClient.invalidateQueries({
        queryKey: enrollmentKeys.summary(variables.schoolId, variables.yearId),
      })
      toast.success('Student transferred successfully')
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      toast.error(parsed.message)
    },
  })
}

// ============================================================================
// CHANGE GRADE
// ============================================================================

export function useUpdateStudentEnrollment() {
  const queryClient = useQueryClient()
  return useMutation<
    EnrollmentResponseDto,
    Error,
    { schoolId: string; yearId: string; studentId: string; data: { gradeLevel?: string; notes?: string } }
  >({
    mutationFn: ({ schoolId, yearId, studentId, data }) => updateStudentEnrollment(schoolId, yearId, studentId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.lists() })
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.summary(variables.schoolId, variables.yearId) })
      queryClient.invalidateQueries({ queryKey: ['students'] })
    },
    onError: (error) => {
      toast.error(parseApiError(error).message)
    },
  })
}

// ============================================================================
// MARK NO-SHOW
// ============================================================================

export function useMarkNoShow() {
  const queryClient = useQueryClient()

  return useMutation<
    EnrollmentResponseDto,
    Error,
    { schoolId: string; yearId: string; studentId: string }
  >({
    mutationFn: ({ schoolId, yearId, studentId }) =>
      markNoShow(schoolId, yearId, studentId),
    onSuccess: (_, variables) => {
      // An exit ends the student's classroom memberships too: rosters and seat counts change.
      queryClient.invalidateQueries({ queryKey: ['sections'] })
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.lists() })
      queryClient.invalidateQueries({
        queryKey: enrollmentKeys.summary(variables.schoolId, variables.yearId),
      })
      toast.success('Student marked as no-show')
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      toast.error(parsed.message)
    },
  })
}

// ============================================================================
// CLOSE ACADEMIC YEAR ENROLLMENTS
// ============================================================================

export function useCloseAcademicYear() {
  const queryClient = useQueryClient()

  return useMutation<
    { closed: number; alreadyClosed: number; errors: number },
    Error,
    { schoolId: string; yearId: string; lastDayOfSchool: string }
  >({
    mutationFn: ({ schoolId, yearId, lastDayOfSchool }) =>
      closeAcademicYearEnrollments(schoolId, yearId, lastDayOfSchool),
    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({ queryKey: enrollmentKeys.lists() })
      queryClient.invalidateQueries({
        queryKey: enrollmentKeys.summary(variables.schoolId, variables.yearId),
      })
      toast.success(`Year-end closure complete: ${result.closed} enrollments closed`)
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      toast.error(parsed.message)
    },
  })
}
