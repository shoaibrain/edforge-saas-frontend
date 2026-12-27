/**
 * usePortalCurrentAcademicYear & usePortalGradingPeriods
 *
 * Shell-local hooks for academic context.
 * Follows the portal hook pattern from usePortalStudentGrades.ts.
 */

import { useQuery } from '@tanstack/react-query'
import type { AcademicYearResponseDto, GradingPeriodResponseDto } from '@aibrains/shared-types'
import { apiGet } from '../lib/api'

// ============================================================================
// KEY FACTORIES
// ============================================================================

const portalAcademicYearKeys = {
  all: ['portal-academic-year'] as const,
  current: (schoolId: string) =>
    [...portalAcademicYearKeys.all, 'current', schoolId] as const,
}

const portalGradingPeriodKeys = {
  all: ['portal-grading-periods'] as const,
  list: (schoolId: string, yearId: string) =>
    [...portalGradingPeriodKeys.all, schoolId, yearId] as const,
}

// ============================================================================
// TYPES
// ============================================================================

export interface AcademicYear {
  id: string
  schoolId: string
  name: string
  startDate: string
  endDate: string
  isCurrent: boolean
  status: string
}

export interface GradingPeriod {
  id: string
  academicYearId: string
  name: string
  startDate: string
  endDate: string
  sortOrder: number
  type?: string
  isActive?: boolean
  reportCardDate?: string
}

// The pages' names for the published response's fields. A row without its id is a failed read.

function toYear({ yearId, schoolId, name, startDate, endDate, isCurrent, status }: AcademicYearResponseDto): AcademicYear {
  if (!yearId) throw new Error('The school year arrived without its id')
  return { id: yearId, schoolId, name, startDate, endDate, isCurrent, status }
}

/** The server keys a period by termId. */
function toPeriod(p: GradingPeriodResponseDto & { id?: string }): GradingPeriod {
  const id = p.termId || p.id
  if (!id) throw new Error('A grading period arrived without its id')
  return {
    id,
    academicYearId: p.yearId,
    name: p.name,
    startDate: p.startDate,
    endDate: p.endDate,
    sortOrder: p.sequence,
    type: p.termType,
    isActive: p.isActive,
    reportCardDate: p.reportCardDate,
  }
}

// ============================================================================
// HOOKS
// ============================================================================

/**
 * Academic years and grading periods live on the identity service
 * at /schools/:schoolId/academic-years (NOT /academics/schools/...).
 * ABAC: JWT-auth only, no permission guard.
 */
export function usePortalCurrentAcademicYear(schoolId: string) {
  return useQuery({
    queryKey: portalAcademicYearKeys.current(schoolId),
    queryFn: async () =>
      toYear(await apiGet<AcademicYearResponseDto>(
        `/schools/${schoolId}/academic-years/current`
      )),
    enabled: !!schoolId,
    staleTime: 10 * 60 * 1000,
    retry: false, // Don't retry — if it fails, pages fall back to activeSchoolYear from shell context
  })
}

export function usePortalGradingPeriods(schoolId: string, yearId: string) {
  return useQuery({
    queryKey: portalGradingPeriodKeys.list(schoolId, yearId),
    queryFn: async () => {
      const res = await apiGet<{ items: GradingPeriodResponseDto[] } | GradingPeriodResponseDto[]>(
        `/schools/${schoolId}/academic-years/${yearId}/grading-periods`
      )
      // Removed periods stay in the list with isActive false (there is no delete).
      return (Array.isArray(res) ? res : res?.items ?? []).filter((p) => p.isActive !== false).map(toPeriod)
    },
    enabled: !!schoolId && !!yearId,
    staleTime: 10 * 60 * 1000,
  })
}
