/**
 * useAcademicYears — TanStack Query hooks for academic year selection
 *
 * Fetches academic years from the Identity service for use in finance forms.
 * Filters to only planning/active years (relevant for new invoices).
 */

import { useQuery } from '@tanstack/react-query'
import { currentAcademicYearKey, SCHOOL_READ_STALE_MS } from '@edforge/api-client/school-reads'
import { getAcademicYears, getCurrentAcademicYear } from '../services/academic-years.service'

export const academicYearKeys = {
  all: ['academicYears'] as const,
  list: (schoolId: string) => [...academicYearKeys.all, 'list', schoolId] as const,
  /** The shell's own key for the current year: one cache entry, read once per school (S4-01, #711 PR-6). */
  current: (schoolId: string) => currentAcademicYearKey(schoolId),
}

export function useAcademicYears(schoolId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: academicYearKeys.list(schoolId),
    queryFn: () => getAcademicYears(schoolId),
    enabled: !!schoolId && (options.enabled ?? true),
    staleTime: 10 * 60 * 1000, // 10 minutes — academic years rarely change
  })
}

export function useCurrentAcademicYear(schoolId: string) {
  return useQuery({
    queryKey: academicYearKeys.current(schoolId),
    queryFn: () => getCurrentAcademicYear(schoolId),
    enabled: !!schoolId,
    staleTime: SCHOOL_READ_STALE_MS,
  })
}
