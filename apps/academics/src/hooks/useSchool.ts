/**
 * useSchool Hooks
 *
 * React Query hooks for school context data:
 * academic years and grading periods (terms).
 */

import { retrySingleHolder, singleHolderMessageKey } from '@edforge/api-client/errors'
import { i18n } from '@edforge/i18n'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  getSchoolProfile,
  getAcademicYears,
  getCurrentAcademicYear,
  getGradingPeriods,
  setCurrentAcademicYear,
  updateAcademicYearStatus,
  type SchoolProfileDto,
  type AcademicYearResponseDto,
  type GradingPeriodResponseDto,
} from '../services/school.service'
import { parseApiError } from '../services/academics.service'

// ============================================================================
// QUERY KEYS
// ============================================================================

export const schoolKeys = {
  all: ['school'] as const,
  profile: (schoolId: string) =>
    [...schoolKeys.all, 'profile', schoolId] as const,
  academicYears: (schoolId: string) =>
    [...schoolKeys.all, 'academic-years', schoolId] as const,
  currentYear: (schoolId: string) =>
    [...schoolKeys.all, 'current-year', schoolId] as const,
  gradingPeriods: (schoolId: string, yearId: string) =>
    [...schoolKeys.all, 'grading-periods', schoolId, yearId] as const,
}

// ============================================================================
// SCHOOL PROFILE
// ============================================================================

/**
 * Hook to fetch a school's profile including gradeRange.
 * Cached for 5 minutes — gradeRange rarely changes mid-session.
 */
export function useSchoolProfile(schoolId: string | null, enabled = true) {
  return useQuery<SchoolProfileDto, Error>({
    queryKey: schoolKeys.profile(schoolId!),
    queryFn: () => getSchoolProfile(schoolId!),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

/**
 * Convenience hook that returns just the grade range from the school profile.
 */
export function useSchoolGradeRange(schoolId: string | null) {
  const { data: profile, isLoading } = useSchoolProfile(schoolId)
  return { gradeRange: profile?.gradeRange ?? null, isLoading }
}

// ============================================================================
// ACADEMIC YEARS
// ============================================================================

/**
 * Hook to fetch all academic years for a school
 */
export function useAcademicYears(schoolId: string, enabled = true) {
  return useQuery<AcademicYearResponseDto[], Error>({
    queryKey: schoolKeys.academicYears(schoolId),
    queryFn: () => getAcademicYears(schoolId),
    enabled: enabled && !!schoolId,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

/**
 * Hook to fetch the current academic year for a school
 */
export function useCurrentAcademicYear(schoolId: string, enabled = true) {
  return useQuery<AcademicYearResponseDto, Error>({
    queryKey: schoolKeys.currentYear(schoolId),
    queryFn: () => getCurrentAcademicYear(schoolId),
    enabled: enabled && !!schoolId,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    // Don't retry on 404 — new schools won't have a current academic year yet
    retry: (failureCount, error) => {
      if ((error as { response?: { status?: number } } | null)?.response?.status === 404) return false
      return failureCount < 2
    },
  })
}

// ============================================================================
// GRADING PERIODS (TERMS)
// ============================================================================

/**
 * Hook to fetch grading periods for a specific academic year
 */
export function useGradingPeriods(
  schoolId: string,
  yearId: string,
  enabled = true
) {
  return useQuery<GradingPeriodResponseDto[], Error>({
    queryKey: schoolKeys.gradingPeriods(schoolId, yearId),
    queryFn: () => getGradingPeriods(schoolId, yearId),
    enabled: enabled && !!schoolId && !!yearId,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

// ============================================================================
// SET CURRENT ACADEMIC YEAR
// ============================================================================

export function useSetCurrentAcademicYear() {
  const queryClient = useQueryClient()

  return useMutation<
    AcademicYearResponseDto,
    Error,
    { schoolId: string; yearId: string }
  >({
    mutationFn: ({ schoolId, yearId }) =>
      retrySingleHolder(() => setCurrentAcademicYear(schoolId, yearId)),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: schoolKeys.academicYears(variables.schoolId),
      })
      queryClient.invalidateQueries({
        queryKey: schoolKeys.currentYear(variables.schoolId),
      })
      toast.success('Academic year set as current')
    },
    onError: (error) => {
      const holderKey = singleHolderMessageKey(error)
      toast.error(holderKey ? String(i18n.t(`common:${holderKey}`)) : parseApiError(error).message)
    },
  })
}

// ============================================================================
// UPDATE ACADEMIC YEAR STATUS
// ============================================================================

export function useUpdateAcademicYearStatus() {
  const queryClient = useQueryClient()

  return useMutation<
    AcademicYearResponseDto,
    Error,
    { schoolId: string; yearId: string; status: AcademicYearResponseDto['status'] }
  >({
    mutationFn: ({ schoolId, yearId, status }) =>
      updateAcademicYearStatus(schoolId, yearId, status),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: schoolKeys.academicYears(variables.schoolId),
      })
      queryClient.invalidateQueries({
        queryKey: schoolKeys.currentYear(variables.schoolId),
      })
      toast.success('Academic year status updated')
    },
    onError: (error) => {
      const parsed = parseApiError(error)
      toast.error(parsed.message)
    },
  })
}
