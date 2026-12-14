/**
 * useStaff Hooks
 *
 * React Query hooks for staff/teacher data fetching.
 * Used by the Section form teacher selector and the Teachers directory.
 *
 * Staff records use the Ed-Fi StaffResponseDto shape with `lastSurname`
 * as the surname field.
 */

import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { StaffSummaryDto } from '@aibrains/shared-types'
import { isCode } from '@edforge/api-client/errors'
import { isUserId, useUserDisplayNames } from '@edforge/finance-services'
import {
  getSchoolStaff,
  getSchoolStaffPage,
  getStaffSummary,
  searchStaff,
  type SchoolStaffPageParams,
  type StaffResponseDto,
  type StaffListResponseDto,
} from '../services/staff.service'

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
  own: (userId: string) => [...staffKeys.all, 'own', userId] as const,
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

/**
 * A school's staff, page by page, searched and filtered by the server (the
 * Teachers directory). Unlike `useSchoolStaff`, which reads one page, it
 * reaches every staff member.
 */
export function useSchoolStaffPages(
  schoolId: string,
  filters: Omit<SchoolStaffPageParams, 'cursor' | 'limit'> = {},
  limit = 50,
) {
  return useInfiniteQuery<StaffListResponseDto, Error>({
    queryKey: staffKeys.schoolStaffPages(schoolId, { ...filters, limit }),
    queryFn: ({ pageParam }) =>
      getSchoolStaffPage(schoolId, { ...filters, limit, cursor: pageParam as string | undefined }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.lastEvaluatedKey : undefined),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

/**
 * The school's directory counts (`GET /staff/summary`). TenantAdmin and the
 * school's leaders only; STAFF_SUMMARY_RESTRICTED is not retried.
 */
export function useStaffSummary(schoolId: string) {
  return useQuery<StaffSummaryDto, Error>({
    queryKey: staffKeys.summary(schoolId),
    queryFn: () => getStaffSummary(schoolId),
    enabled: !!schoolId,
    staleTime: 30_000,
    retry: (failures, error) => !isCode(error, 'STAFF_SUMMARY_RESTRICTED') && failures < 2,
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
 * Hook to search staff by name (for autocomplete).
 * Only queries when the search term is >= 2 characters.
 */
export function useStaffSearch(term: string, enabled = true) {
  return useQuery<StaffListResponseDto, Error>({
    queryKey: staffKeys.search(term),
    queryFn: () => searchStaff(term),
    enabled: enabled && term.length >= 2,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  })
}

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
