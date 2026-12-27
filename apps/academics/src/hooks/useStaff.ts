/**
 * useStaff Hooks
 *
 * React Query hooks for staff/teacher data fetching.
 * Used by the Section form teacher selector and the Teachers directory.
 *
 * Staff records use the Ed-Fi StaffResponseDto shape with `lastSurname`
 * as the surname field.
 */

import { useQuery } from '@tanstack/react-query'
import { isUserId, useUserDisplayNames } from '@edforge/finance-services'
import {
  getAllSchoolStaff,
  getSchoolStaff,
  type SchoolStaffPageParams,
} from '../services/staff.service'
import type { StaffListResponseDto, StaffResponseDto } from '@aibrains/shared-types'

// ============================================================================
// QUERY KEYS
// ============================================================================

export const ENDED_EMPLOYMENT: ReadonlySet<string> = new Set(['terminated', 'resigned', 'retired'])

export const staffKeys = {
  all: ['staff'] as const,
  schoolStaff: (schoolId: string) => [...staffKeys.all, 'school', schoolId] as const,
  schoolStaffPages: (schoolId: string, filters: Omit<SchoolStaffPageParams, 'cursor'>) =>
    [...staffKeys.all, 'school', schoolId, 'pages', filters] as const,
  search: (term: string) => [...staffKeys.all, 'search', term] as const,
  summary: (schoolId: string) => [...staffKeys.all, 'summary', schoolId] as const,
  // Only the id. The shared account read keeps the whole record under ['staff', 'own'].
  own: (userId: string) => [...staffKeys.all, 'own-id', userId] as const,
}

// ============================================================================
// SCHOOL STAFF
// ============================================================================

/**
 * Hook to fetch all staff assigned to a school.
 * Used to populate the teacher selector dropdown.
 */
export function useSchoolStaff(schoolId: string, enabled = true) {
  return useQuery<StaffListResponseDto, Error>({
    queryKey: staffKeys.schoolStaff(schoolId),
    queryFn: () => getSchoolStaff(schoolId),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

/** Every staff member of the school, for a teacher field that has to find any of them. */
export function useAllSchoolStaff(schoolId: string, enabled = true) {
  return useQuery<StaffResponseDto[], Error>({
    queryKey: [...staffKeys.schoolStaff(schoolId), 'all'],
    queryFn: () => getAllSchoolStaff(schoolId),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

/**
 * Helper to extract staff array from paginated response.
 * Handles both paginated objects and raw arrays.
 */
export function flattenStaffData(
  data: StaffListResponseDto | undefined
): StaffResponseDto[] {
  if (!data) return []
  if (Array.isArray(data)) return data
  return data.items ?? []
}

/**
 * Helper to get a staff display name.
 * Uses the Ed-Fi `lastSurname` field for the surname.
 */
export function getStaffDisplayName(staff: StaffResponseDto): string {
  const first = staff.firstName || ''
  const middle = staff.middleName || ''
  const last = staff.lastSurname || ''

  const parts = [first]
  if (middle) parts.push(middle)
  if (last) parts.push(last)
  return parts.join(' ').trim() || staff.email || 'Unknown'
}

// ============================================================================
// STAFF SEARCH
// ============================================================================

/**
 * Names for user ids on exam records (createdBy/updatedBy): the school's
 * staff by linked user id. `userIds` that are not on the staff list (a
 * tenant or org admin who is not staff, EXM-4) are named by the identity
 * display-name lookup finance's audit lines use. Anyone still unknown reads
 * as `fallback`, never a raw id.
 */
export function useStaffNames(schoolId: string, fallback: string, enabled = true, userIds: ReadonlyArray<string | undefined> = []): (userId: string | undefined) => string {
  const { data } = useSchoolStaff(schoolId, enabled)
  const byUser = new Map(flattenStaffData(data).filter((s) => !!s.userId).map((s) => [s.userId as string, getStaffDisplayName(s)]))
  const others = useUserDisplayNames(enabled && data ? userIds.filter((id): id is string => isUserId(id) && !byUser.has(id)) : [])
  return (userId) => (userId && (byUser.get(userId) || others[userId])) || fallback
}
