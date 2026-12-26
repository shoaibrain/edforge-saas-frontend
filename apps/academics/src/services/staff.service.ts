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

/** The most the server returns in one page; it gives 20 when not asked. */
const STAFF_PAGE = 100

/**
 * Everyone on a school's staff: GET /schools/:schoolId/staff, page after page.
 * The pickers and the names on records need the whole list, not its first page.
 */
export async function getSchoolStaff(
  schoolId: string
): Promise<StaffListResponseDto> {
  const items: StaffResponseDto[] = []
  let cursor: string | undefined
  for (;;) {
    const result = await apiGet<StaffListResponseDto | StaffResponseDto[]>(
      `/schools/${schoolId}/staff`,
      { limit: STAFF_PAGE, ...(cursor && { cursor }) }
    )
    const page = Array.isArray(result) ? { items: result, hasMore: false, lastEvaluatedKey: undefined } : result
    items.push(...(page.items ?? []))
    const next = page.hasMore ? page.lastEvaluatedKey : undefined
    if (!next || next === cursor) return { items, hasMore: false } as StaffListResponseDto
    cursor = next
  }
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
