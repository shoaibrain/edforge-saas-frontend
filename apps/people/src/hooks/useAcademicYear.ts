/**
 * Academic Year Hook
 *
 * Fetches the current academic year for a school. Used by the staff
 * overview dashboard to resolve academicYearId for enrollment summary
 * and grade queries.
 */

import { useQuery } from '@tanstack/react-query'
import { readApiError } from '@edforge/api-client/errors'
import { currentAcademicYearKey, SCHOOL_READ_STALE_MS } from '@edforge/api-client/school-reads'
import { apiGet } from '../lib/api'

// ============================================================================
// TYPES
// ============================================================================

export interface AcademicYear {
  yearId: string
  schoolId: string
  name: string
  startDate: string
  endDate: string
  isCurrent: boolean
  status: 'planning' | 'active' | 'completed' | 'archived'
}

// ============================================================================
// HOOK
// ============================================================================

export function useCurrentAcademicYear(schoolId: string | undefined, enabled = true) {
  return useQuery<AcademicYear | null, Error>({
    // The one current-year entry the shell read at boot (S4-01). 404 → null.
    queryKey: currentAcademicYearKey(schoolId),
    queryFn: async () => {
      try {
        return await apiGet<AcademicYear>(
          `/schools/${schoolId}/academic-years/current`,
        )
      } catch (err) {
        if (readApiError(err).status === 404) return null
        throw err
      }
    },
    enabled: enabled && !!schoolId,
    staleTime: SCHOOL_READ_STALE_MS,
    refetchOnWindowFocus: false,
  })
}
