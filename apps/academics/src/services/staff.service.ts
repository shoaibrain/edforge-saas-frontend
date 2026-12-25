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
import type { StaffResponseDto, StaffListResponseDto } from '@aibrains/shared-types'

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

/** The whole school staff, page by page (the server answers 100 at most). A picker searches only what it holds. */
export async function getAllSchoolStaff(schoolId: string): Promise<StaffResponseDto[]> {
  const all: StaffResponseDto[] = []
  let cursor: string | undefined
  do {
    const page = await apiGet<StaffListResponseDto>(`/schools/${schoolId}/staff`, { limit: 100, ...(cursor && { cursor }) })
    all.push(...(page.items ?? []))
    cursor = page.hasMore ? page.lastEvaluatedKey : undefined
  } while (cursor)
  return all
}

export interface SchoolStaffPageParams {
  /** First name, last name or email (≥ 2 characters). */
  search?: string
  role?: string
  employmentStatus?: string
  limit?: number
  cursor?: string
}

// ============================================================================
// EXPORTED SERVICE OBJECT
// ============================================================================

/**
 * The staff record linked to the signed-in user, or null when there is none.
 * GET /users/:id (self access); the server reads the same link to decide
 * whether a staff member is on a classroom.
 */
export async function getOwnStaffId(userId: string): Promise<string | null> {
  const user = await apiGet<{ staffId?: string | null }>(`/users/${encodeURIComponent(userId)}`)
  return user?.staffId || null
}
