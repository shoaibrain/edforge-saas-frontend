/**
 * Staff Service
 *
 * API client for staff/teacher lookups.
 * Used primarily by the Section form's teacher selector and the Teachers directory.
 *
 * The backend bridges User → Staff automatically: when a User is assigned to a
 * school with a staffRole, a linked Staff record is created. This service
 * calls the Ed-Fi Staff endpoints directly.
 */

import { apiGet } from '../lib/api'
import type { StaffResponseDto, StaffListResponseDto, StaffSummaryDto } from '@aibrains/shared-types'

// Re-export types for convenience
export type { StaffResponseDto, StaffListResponseDto } from '@aibrains/shared-types'

// ============================================================================
// STAFF OPERATIONS
// ============================================================================

/**
 * Get staff assigned to a school.
 *
 * GET /schools/:schoolId/staff
 *
 * Returns Ed-Fi StaffResponseDto records linked to the school.
 */
export async function getSchoolStaff(
  schoolId: string
): Promise<StaffListResponseDto> {
  const result = await apiGet<StaffListResponseDto | StaffResponseDto[]>(
    `/schools/${schoolId}/staff`
  )

  // Handle both array and paginated response shapes
  if (Array.isArray(result)) {
    return {
      items: result,
      hasMore: false,
    } as StaffListResponseDto
  }

  return result as StaffListResponseDto
}

export interface SchoolStaffPageParams {
  /** First name, last name or email (≥ 2 characters). */
  search?: string
  role?: string
  employmentStatus?: string
  limit?: number
  cursor?: string
}

/**
 * One page of a school's staff directory, searched and filtered on the server:
 * the same source as People → Staff.
 * GET /staff?schoolId=&search=&role=&employmentStatus=&limit=&cursor=
 */
export async function getSchoolStaffPage(
  schoolId: string,
  params: SchoolStaffPageParams,
): Promise<StaffListResponseDto> {
  const query: Record<string, unknown> = { schoolId }
  if (params.search) query.search = params.search
  if (params.role) query.role = params.role
  if (params.employmentStatus) query.employmentStatus = params.employmentStatus
  if (params.limit) query.limit = params.limit
  if (params.cursor) query.cursor = params.cursor
  return apiGet<StaffListResponseDto>('/staff', query)
}

/**
 * The school's directory counts, over the same people as its staff list.
 * GET /staff/summary?schoolId= (TenantAdmin, or the school's Principal/VicePrincipal)
 */
export async function getStaffSummary(schoolId: string): Promise<StaffSummaryDto> {
  return apiGet<StaffSummaryDto>('/staff/summary', { schoolId })
}

/**
 * Search staff by name
 * GET /staff/search/:term
 */
export async function searchStaff(
  term: string
): Promise<StaffListResponseDto> {
  const result = await apiGet<StaffListResponseDto | StaffResponseDto[]>(
    `/staff/search/${encodeURIComponent(term)}`
  )

  // Handle both array and paginated response shapes
  if (Array.isArray(result)) {
    return {
      items: result,
      hasMore: false,
    } as StaffListResponseDto
  }

  return result as StaffListResponseDto
}

/**
 * Get a single staff member by ID
 * GET /staff/:staffId
 */
export async function getStaffMember(
  staffId: string
): Promise<StaffResponseDto> {
  return apiGet<StaffResponseDto>(`/staff/${staffId}`)
}

// ============================================================================
// EXPORTED SERVICE OBJECT
// ============================================================================

export const staffService = {
  getSchoolStaff,
  searchStaff,
  getStaffMember,
}

/**
 * The staff record linked to the signed-in user, or null when there is none.
 * GET /users/:id (self access); the server reads the same link to decide
 * whether a staff member is on a classroom.
 */
export async function getOwnStaffId(userId: string): Promise<string | null> {
  const user = await apiGet<{ staffId?: string | null }>(`/users/${encodeURIComponent(userId)}`)
  return user?.staffId || null
}
