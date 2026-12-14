/**
 * Academics Overview Hooks
 *
 * React Query hooks behind the Academics overview: the dashboard overview
 * (students enrolled this year, today's summary) and the at-risk list.
 */

import { useMemo, useEffect, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { seedFrom, shellKeys } from '../lib/shell-cache'
import { usePermission } from '@edforge/abac'
import { retryTransient } from '@edforge/api-client/errors'
import { useSchoolToday } from '@edforge/date-utils'
import { LOW_ATTENDANCE_THRESHOLD, atRiskWindow } from '@edforge/config/attendance'
import {
  getDashboardOverview,
  getEnrollmentSummary,
  getSections,
  getAttendanceSummary,
  getAttendanceAlerts,
  type AttendanceAlertsResult,
  type DashboardOverviewResponse,
  type EnrollmentSummaryResponse,
  type DailyAttendanceSummary,
  type AttendanceAlert,
  type SectionListResponseDto,
} from '../services/academics.service'
export type { AttendanceAlert } from '../services/academics.service'
import { useCurrentAcademicYear, useGradingPeriods } from './useSchool'

// ============================================================================
// DEBUG INSTRUMENTATION
// ============================================================================

const DEBUG = typeof localStorage !== 'undefined' && localStorage.getItem('edforge-debug') === 'true';

// ============================================================================
// QUERY KEYS
// ============================================================================

export const overviewKeys = {
  all: ['academics-overview'] as const,
  dashboardOverview: (schoolId: string, yearId: string, date: string) =>
    [...overviewKeys.all, 'dashboard', schoolId, yearId, date] as const,
  enrollment: (schoolId: string, yearId: string) =>
    [...overviewKeys.all, 'enrollment', schoolId, yearId] as const,
  sections: (schoolId: string) =>
    [...overviewKeys.all, 'sections', schoolId] as const,
  attendance: (schoolId: string, date: string) =>
    [...overviewKeys.all, 'attendance', schoolId, date] as const,
}

// ============================================================================
// HOOK: useAcademicsOverview — Core KPI data
// ============================================================================

export interface AcademicsOverviewData {
  totalEnrolled: number | null
  recentEnrollments: number | null
  enrollmentByGradeLevel: Record<string, number> | null
  enrollmentByStatus: Record<string, number> | null
  activeSections: number | null
  sectionsList: SectionListResponseDto | null
  todayAttendanceRate: number | null
  todayAttendanceSummary: DailyAttendanceSummary | null
  isLoading: boolean
  isPartiallyLoaded: boolean
  errors: Array<{ source: string; error: Error }>
}

export function useAcademicsOverview(
  schoolId: string | null,
  academicYearId: string | undefined
): AcademicsOverviewData {
  const today = useSchoolToday()
  const enabled = !!schoolId && !!academicYearId

  // ABAC: skip enrollment API if user lacks enrollment:view permission
  const canViewEnrollment = usePermission('view', 'enrollment', schoolId ?? undefined)

  // Primary: unified dashboard overview endpoint (1 call instead of 3)
  const client = useQueryClient()
  const dashboard = useQuery<DashboardOverviewResponse, Error>({
    queryKey: overviewKeys.dashboardOverview(schoolId!, academicYearId!, today),
    // Today's read of the same overview, when the shell made it.
    ...seedFrom<DashboardOverviewResponse>(client, shellKeys.dashboardOverview(schoolId ?? '', academicYearId ?? '', today)),
    queryFn: () => getDashboardOverview(schoolId!, academicYearId!, today),
    enabled,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
  })

  // Fallback: individual queries if unified endpoint fails (e.g., 404 before backend deploy)
  const unifiedFailed = dashboard.isError
  const fallbackEnabled = enabled && unifiedFailed

  const enrollment = useQuery<EnrollmentSummaryResponse, Error>({
    queryKey: overviewKeys.enrollment(schoolId!, academicYearId!),
    queryFn: () => getEnrollmentSummary(schoolId!, academicYearId!),
    enabled: fallbackEnabled && canViewEnrollment,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
  })

  const sections = useQuery<SectionListResponseDto, Error>({
    queryKey: overviewKeys.sections(schoolId!),
    queryFn: () =>
      getSections({
        schoolId: schoolId!,
        isActive: true,
        academicYearId,
        limit: 200,
      }),
    enabled: fallbackEnabled,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
  })

  const attendance = useQuery<DailyAttendanceSummary, Error>({
    queryKey: overviewKeys.attendance(schoolId!, today),
    queryFn: () => getAttendanceSummary(schoolId!, today),
    enabled: fallbackEnabled,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
  })

  // Debug: log which query strategy is active
  const prevStrategy = useRef<string | null>(null)
  useEffect(() => {
    if (!DEBUG) return
    const strategy = unifiedFailed ? 'fallback' : 'unified'
    if (prevStrategy.current !== strategy) {
      console.debug('[Academics Overview] Query strategy:', strategy, {
        dashboardStatus: dashboard.status,
        dashboardError: dashboard.error?.message,
      })
      prevStrategy.current = strategy
    }
  }, [unifiedFailed, dashboard.status, dashboard.error])

  // Debug: log individual query success/failure
  useEffect(() => {
    if (!DEBUG || !fallbackEnabled) return
    console.debug('[Academics Overview] Fallback query states:', {
      enrollment: enrollment.status + (enrollment.error ? ` (${enrollment.error.message})` : ''),
      sections: sections.status + (sections.error ? ` (${sections.error.message})` : ''),
      attendance: attendance.status + (attendance.error ? ` (${attendance.error.message})` : ''),
    })
  }, [fallbackEnabled, enrollment.status, sections.status, attendance.status, enrollment.error, sections.error, attendance.error])

  // Aggregate: prefer unified, fall back to individual
  if (dashboard.isSuccess && dashboard.data) {
    const d = dashboard.data

    // Debug: data consistency check on unified response
    if (DEBUG) {
      const hasEnrollment = d.enrollment != null
      const hasAttendance = d.attendance != null
      const hasSections = d.activeSectionsCount != null
      if (!hasEnrollment || !hasAttendance || !hasSections) {
        console.debug('[Academics Overview] Unified response missing data:', {
          hasEnrollment, hasAttendance, hasSections,
        })
      }
    }

    return {
      totalEnrolled: canViewEnrollment ? d.enrollment.totalEnrolled : null,
      recentEnrollments: canViewEnrollment ? d.enrollment.recentEnrollments ?? null : null,
      enrollmentByGradeLevel: canViewEnrollment ? d.enrollment.byGradeLevel : null,
      enrollmentByStatus: canViewEnrollment ? d.enrollment.byStatus : null,
      activeSections: d.activeSectionsCount,
      sectionsList: null, // Unified endpoint doesn't return full sections list
      todayAttendanceRate: d.attendance?.attendanceRate ?? null,
      todayAttendanceSummary: d.attendance
        ? {
            date: d.attendance.date,
            totalStudents: d.attendance.totalStudents,
            totalRecorded: d.attendance.totalRecorded,
            present: d.attendance.present,
            absent: d.attendance.absent,
            late: d.attendance.late,
            excused: d.attendance.excused,
            attendanceRate: d.attendance.attendanceRate,
          } as DailyAttendanceSummary
        : null,
      isLoading: false,
      isPartiallyLoaded: true,
      errors: [],
    }
  }

  // Fallback aggregation
  const isLoading = unifiedFailed
    ? enrollment.isLoading || sections.isLoading || attendance.isLoading
    : dashboard.isLoading
  const isPartiallyLoaded =
    !isLoading && (enrollment.isSuccess || sections.isSuccess || attendance.isSuccess)
  const errors: Array<{ source: string; error: Error }> = []
  if (fallbackEnabled) {
    if (enrollment.error) errors.push({ source: 'enrollment', error: enrollment.error })
    if (sections.error) errors.push({ source: 'sections', error: sections.error })
    if (attendance.error) errors.push({ source: 'attendance', error: attendance.error })
  }

  // Debug: data consistency check on fallback
  if (DEBUG && isPartiallyLoaded) {
    console.debug('[Academics Overview] Fallback partial data:', {
      hasEnrollment: enrollment.isSuccess,
      hasSections: sections.isSuccess,
      hasAttendance: attendance.isSuccess,
      errorCount: errors.length,
    })
  }

  return {
    totalEnrolled: enrollment.data?.totalEnrolled ?? null,
    recentEnrollments: null, // Only available via unified dashboard endpoint
    enrollmentByGradeLevel: enrollment.data?.byGradeLevel ?? null,
    enrollmentByStatus: enrollment.data?.byStatus ?? null,
    activeSections: sections.data ? sections.data.items.length : null,
    sectionsList: sections.data ?? null,
    todayAttendanceRate: attendance.data?.attendanceRate ?? null,
    todayAttendanceSummary: attendance.data ?? null,
    isLoading,
    isPartiallyLoaded,
    errors,
  }
}

// ============================================================================
// HOOK: useEnrolledThisYear — the one student count
// ============================================================================

/**
 * Students enrolled this year: the current year's enrollment records that are
 * enrolled or active, test records left out, counted by the server. Every
 * student headline reads this, so they all show the same number.
 */
export interface EnrolledThisYear {
  total: number | null
  byGrade: Readonly<Record<string, number>>
  yearId: string | null
  loading: boolean
  /** False when the reader's role may not see enrollment. */
  allowed: boolean
}

const NO_GRADES: Readonly<Record<string, number>> = {}

export function useEnrolledThisYear(schoolId: string | null): EnrolledThisYear {
  const year = useCurrentAcademicYear(schoolId ?? '', !!schoolId)
  const yearId = year.data?.yearId
  const overview = useAcademicsOverview(schoolId, yearId)
  const allowed = usePermission('view', 'enrollment', schoolId ?? undefined)
  return {
    total: overview.totalEnrolled,
    byGrade: overview.enrollmentByGradeLevel ?? NO_GRADES,
    yearId: yearId ?? null,
    loading: year.isLoading || overview.isLoading,
    allowed,
  }
}

// ============================================================================
// Attendance trend point (the student record's chart)
// ============================================================================

export interface AttendanceTrendPoint {
  date: string
  displayDate: string
  rate: number | null
  present: number
  absent: number
  total: number
}

// ============================================================================
// HOOK: useAtRiskStudents — students below the threshold, term to date
// ============================================================================

/**
 * The students whose attendance this term so far is below the threshold
 * (Q7, S3-01), lowest first. Before the first term, or with no terms, the
 * year so far. Waits for the year's terms; the page already reads the year.
 */
export function useAtRiskStudents(
  schoolId: string | null,
  academicYearId: string | undefined,
): { students: AttendanceAlert[]; totalAtRiskCount?: number; isLoading: boolean } {
  const today = useSchoolToday()
  const enabled = !!schoolId && !!academicYearId
  const canViewAttendance = usePermission('view', 'attendance', schoolId ?? undefined)
  const periods = useGradingPeriods(schoolId ?? '', academicYearId ?? '', enabled)
  const yearStart = useCurrentAcademicYear(schoolId ?? '', enabled).data?.startDate
  const span = periods.isPending ? null : atRiskWindow(today, periods.data, yearStart)

  const { data, isLoading } = useQuery<AttendanceAlertsResult, Error>({
    queryKey: [...overviewKeys.all, 'alerts-attendance', schoolId, span?.from],
    queryFn: () => getAttendanceAlerts(schoolId!, academicYearId!, LOW_ATTENDANCE_THRESHOLD, span!.from, span!.to),
    enabled: enabled && canViewAttendance && !!span,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  })

  const students = useMemo(
    () =>
      data
        ? [...data.alerts].sort((a, b) => {
            if (a.attendanceRate == null && b.attendanceRate == null) return 0
            if (a.attendanceRate == null) return 1
            if (b.attendanceRate == null) return -1
            return a.attendanceRate - b.attendanceRate
          })
        : [],
    [data],
  )
  return { students, totalAtRiskCount: data?.totalAtRiskCount, isLoading }
}
