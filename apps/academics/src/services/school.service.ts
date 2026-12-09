/**
 * School Service
 *
 * API client for school-level context data: academic years, terms/grading periods.
 * Used by section forms and scheduling page to populate selectors.
 */

import { apiGet, apiPut } from '../lib/api'
import { readApiError } from '@edforge/api-client/errors'

// ============================================================================
// TYPES
// ============================================================================

/**
 * Academic year response from the Identity service
 */
export interface AcademicYearResponseDto {
  yearId: string
  schoolId: string
  name: string
  startDate: string
  endDate: string
  isCurrent: boolean
  status: 'planning' | 'active' | 'completed' | 'archived'
  createdAt: string
  updatedAt: string
}

/**
 * Grading period / term response
 */
export interface GradingPeriodResponseDto {
  /**
   * Canonical id of the grading period. The backend response schema names this
   * `termId`; some older payloads carried `periodId`. Prefer `termId`.
   */
  termId: string
  periodId?: string
  yearId: string
  schoolId: string
  name: string
  periodType: 'semester' | 'trimester' | 'quarter' | 'term' | 'full_year'
  startDate: string
  endDate: string
  sequence: number
  isCurrent: boolean
  isActive?: boolean
  gradesDueDate?: string
  reportCardDate?: string
  /** The term's exam window, when the school set one. */
  examStartDate?: string
  examEndDate?: string
  createdAt: string
  updatedAt: string
}

// ============================================================================
// ACADEMIC YEAR OPERATIONS
// ============================================================================

/**
 * List academic years for a school
 * GET /schools/:schoolId/academic-years
 *
 * The backend may return either a raw array or a paginated object
 * with an `items` property. We normalize to a plain array.
 */
export async function getAcademicYears(
  schoolId: string
): Promise<AcademicYearResponseDto[]> {
  const raw = await apiGet<AcademicYearResponseDto[] | { items: AcademicYearResponseDto[] }>(
    `/schools/${schoolId}/academic-years`
  )
  return Array.isArray(raw) ? raw : (raw?.items ?? [])
}

/**
 * Get the current academic year for a school
 * GET /schools/:schoolId/academic-years/current
 *
 * A 404 means no year is current yet (normal during setup): null, as the
 * shell's read of the same shared cache entry gives (S4-01). Any other
 * failure throws.
 */
export async function getCurrentAcademicYear(
  schoolId: string
): Promise<AcademicYearResponseDto | null> {
  try {
    return await apiGet<AcademicYearResponseDto>(
      `/schools/${schoolId}/academic-years/current`
    )
  } catch (err) {
    if (readApiError(err).status === 404) return null
    throw err
  }
}

/**
 * Get grading periods (terms) for an academic year
 * GET /schools/:schoolId/academic-years/:yearId/grading-periods
 *
 * Same normalization as getAcademicYears — handles both array and paginated shapes.
 */
export async function getGradingPeriods(
  schoolId: string,
  yearId: string
): Promise<GradingPeriodResponseDto[]> {
  const raw = await apiGet<GradingPeriodResponseDto[] | { items: GradingPeriodResponseDto[] }>(
    `/schools/${schoolId}/academic-years/${yearId}/grading-periods`
  )
  // Removed periods stay in the list with isActive false (the server has no delete).
  return (Array.isArray(raw) ? raw : (raw?.items ?? [])).filter((p) => p.isActive !== false)
}

// ============================================================================
// ACADEMIC YEAR MUTATIONS
// ============================================================================

/**
 * Set an academic year as the current year for a school.
 * Backend clears `isCurrent` from any previously-current year atomically.
 * PUT /schools/:schoolId/academic-years/:yearId/set-current
 */
export async function setCurrentAcademicYear(
  schoolId: string,
  yearId: string
): Promise<AcademicYearResponseDto> {
  return apiPut<AcademicYearResponseDto>(
    `/schools/${schoolId}/academic-years/${yearId}/set-current`
  )
}

/**
 * Update the status of an academic year
 * PUT /schools/:schoolId/academic-years/:yearId/status
 */
export async function updateAcademicYearStatus(
  schoolId: string,
  yearId: string,
  status: AcademicYearResponseDto['status']
): Promise<AcademicYearResponseDto> {
  return apiPut<AcademicYearResponseDto>(
    `/schools/${schoolId}/academic-years/${yearId}/status`,
    { status }
  )
}

// ============================================================================
// SCHOOL PROFILE
// ============================================================================

/**
 * Minimal school profile for grade-range filtering.
 * The Shell's mapApiSchool() strips gradeRange, so the Academics MFE
 * fetches directly to get the full response including gradeRange.
 */
export interface SchoolProfileDto {
  schoolId: string
  name: string
  schoolCode: string
  /**
   * Nepal IEMIS school code — the government-issued identifier used to
   * gate the IEMIS bulk student import flow. Required for PABSON tenants
   * at creation (enforced backend-side); optional on other archetypes.
   * Presence here is the canonical "this school can receive IEMIS imports"
   * signal used by the IemisImport page.
   */
  emisSchoolCode?: string
  schoolType: string
  gradeRange?: { start: string; end: string }
  /**
   * P1: school's chosen subset of the global grade-level catalog. Always
   * populated by the backend (`schoolEntityToDto` backfills it from
   * `gradeRange` for legacy rows lacking the column). Prefer reading this
   * over `gradeRange` in new code — `useSchoolEnabledGradeOptions()`
   * handles the fallback.
   */
  enabledGradeLevels?: string[]
  status: string
}

/**
 * Get a school's profile including gradeRange.
 * GET /schools/:schoolId
 */
export async function getSchoolProfile(
  schoolId: string
): Promise<SchoolProfileDto> {
  return apiGet<SchoolProfileDto>(`/schools/${schoolId}`)
}

// ============================================================================
// EXPORTED SERVICE OBJECT
// ============================================================================

export const schoolService = {
  getSchoolProfile,
  getAcademicYears,
  getCurrentAcademicYear,
  getGradingPeriods,
  setCurrentAcademicYear,
  updateAcademicYearStatus,
}
