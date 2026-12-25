/**
 * usePortalStudentAttendance — Shell-local hooks for student attendance
 *
 * Two hooks: records (date-range list) and summary (aggregate counts).
 * Follows the portal hook pattern from usePortalStudentGrades.ts.
 */

import { useQuery } from '@tanstack/react-query'
import type { StudentAttendanceSummaryDto } from '@aibrains/shared-types'
import { apiGet } from '../lib/api'
import { usePortalRequest } from '../lib/portal-role'

// ============================================================================
// QUERY KEY FACTORY
// ============================================================================

const portalAttendanceKeys = {
  all: ['portal-attendance'] as const,
  summaries: () => [...portalAttendanceKeys.all, 'summary'] as const,
  summary: (studentId: string) =>
    [...portalAttendanceKeys.summaries(), studentId] as const,
  records: () => [...portalAttendanceKeys.all, 'records'] as const,
  record: (studentId: string, startDate: string, endDate: string) =>
    [...portalAttendanceKeys.records(), studentId, startDate, endDate] as const,
}

// ============================================================================
// TYPES
// ============================================================================

export type AttendanceSummary = StudentAttendanceSummaryDto

/** A count that did not arrive is a failed read: it is never drawn as an empty card. */
function complete(summary: AttendanceSummary): AttendanceSummary {
  const counts = [summary?.totalDays, summary?.present, summary?.absent, summary?.late, summary?.excused]
  if (counts.some((n) => typeof n !== 'number') || summary.attendanceRate === undefined) {
    throw new Error('The attendance summary is incomplete')
  }
  return summary
}

export interface AttendanceRecord {
  id: string
  studentId: string
  date: string
  status: 'present' | 'absent' | 'late' | 'excused'
  periodOrCourse?: string
  notes?: string
  excuseType?: string
  createdAt: string
  updatedAt: string
}

// ============================================================================
// HOOKS
// ============================================================================

export function usePortalAttendanceSummary(
  studentId: string,
  schoolId: string,
  options?: { academicYearId?: string }
) {
  const request = usePortalRequest()
  return useQuery({
    queryKey: portalAttendanceKeys.summary(studentId),
    queryFn: async () =>
      complete(await apiGet<AttendanceSummary>(
        `/academics/students/${studentId}/attendance/summary`,
        {
          schoolId,
          ...(options?.academicYearId && { academicYearId: options.academicYearId }),
        },
        request
      )),
    enabled: !!studentId && !!schoolId,
    staleTime: 2 * 60 * 1000, // 2 minutes — attendance can change during the day
  })
}

export function usePortalStudentAttendance(
  studentId: string,
  schoolId: string,
  startDate: string,
  endDate: string
) {
  const request = usePortalRequest()
  return useQuery({
    queryKey: portalAttendanceKeys.record(studentId, startDate, endDate),
    queryFn: async () => {
      // Backend returns AttendanceListResponseDto = { items: AttendanceRecord[], hasMore }
      // but some endpoints may return a raw array. Normalize to always return AttendanceRecord[].
      const res = await apiGet<{ items: AttendanceRecord[]; hasMore?: boolean } | AttendanceRecord[]>(
        `/academics/students/${studentId}/attendance`,
        { schoolId, startDate, endDate },
        request
      )
      return Array.isArray(res) ? res : res?.items ?? []
    },
    enabled: !!studentId && !!schoolId && !!startDate && !!endDate,
    staleTime: 2 * 60 * 1000,
  })
}
