/**
 * Home Page Data Hooks — V2
 *
 * React Query hooks for the home page command center.
 * Orchestrates parallel data fetching from academics and finance APIs.
 *
 * Debug mode: set `localStorage.setItem('edforge-debug', 'true')` to enable
 * console logging for query strategies, fallback states, and data consistency.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useDashboardSummary } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import type { DashboardSummary } from '@edforge/types'
import { addIsoDays, schoolToday } from '@edforge/date-utils'
import { useSettings } from '../lib/shell-context'
import {
  getAcademicsOverview,
  getEnrollmentSummary,
  getAttendanceAlerts,
  getAttendanceTrend,
  getAttendanceOverview,
  getCurrentAcademicYear,
  getTeacherSections,
  getYearClassrooms,
  type AcademicsOverviewResponse,
  type EnrollmentSummaryResponse,
  type AttendanceAlertItem,
  type AttendanceOverviewResponse,
  type DailyAttendanceSummary,
  type SectionCompletionItem,
  type TeacherSectionItem,
} from '../services/home.service'
import type { ActivityItem } from '../components/home/RecentActivityFeed'
import type { SectionAttendanceItem } from '../components/home/AttendanceBySectionCard'

// ============================================================================
// CONSTANTS
// ============================================================================

export const ATTENDANCE_THRESHOLD = 80

// ============================================================================
// DEBUG LOGGING (Ticket 1.2)
// ============================================================================

const DEBUG =
  typeof window !== 'undefined' &&
  localStorage.getItem('edforge-debug') === 'true'

function debugLog(tag: string, ...args: unknown[]) {
  if (DEBUG) console.log(`[Home:${tag}]`, ...args)
}

// ============================================================================
// RETRY DELAY — Exponential backoff (Ticket 1.2)
// ============================================================================

const retryDelay = (attempt: number) => Math.min(1000 * 2 ** attempt, 10000)

// ============================================================================
// HELPERS
// ============================================================================

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const eventDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diffDays = Math.floor((today.getTime() - eventDay.getTime()) / (1000 * 60 * 60 * 24))

  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })

  if (diffDays === 0) return `Today · ${time}`
  if (diffDays === 1) return `Yesterday · ${time}`
  return `${diffDays} days ago · ${time}`
}

// ============================================================================
// QUERY KEYS
// ============================================================================

export const homeKeys = {
  all: ['home'] as const,
  academicYear: (schoolId: string) =>
    [...homeKeys.all, 'academic-year', schoolId] as const,
  overview: (schoolId: string, yearId: string, date: string) =>
    [...homeKeys.all, 'overview', schoolId, yearId, date] as const,
  enrollmentFallback: (schoolId: string, yearId: string) =>
    [...homeKeys.all, 'enrollment-fallback', schoolId, yearId] as const,
  alerts: (schoolId: string, yearId: string) =>
    [...homeKeys.all, 'alerts', schoolId, yearId] as const,
  trend: (schoolId: string) =>
    [...homeKeys.all, 'trend', schoolId] as const,
  // Ticket 1.4: include academicYearId in teacher sections key
  teacherSections: (schoolId: string, academicYearId?: string) =>
    [...homeKeys.all, 'teacher-sections', schoolId, academicYearId ?? 'none'] as const,
  attendanceOverview: (schoolId: string, yearId: string, date: string) =>
    [...homeKeys.all, 'attendance-overview', schoolId, yearId, date] as const,
  classrooms: (schoolId: string, yearId: string) =>
    [...homeKeys.all, 'classrooms', schoolId, yearId] as const,
}

// ============================================================================
// HOOK: useHomeAcademicYear
// ============================================================================

export function useHomeAcademicYear(schoolId: string | null) {
  // The current AY changes once per year. Background polling here is pure noise —
  // the value React Query already has is correct for the entire session.
  return useQuery({
    queryKey: homeKeys.academicYear(schoolId!),
    queryFn: () => getCurrentAcademicYear(schoolId!),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retryDelay,
  })
}

// ============================================================================
// HOOK: useAcademicsSnapshot — enrolled this year and active classrooms
// ============================================================================

export function useAcademicsSnapshot(
  schoolId: string | null,
  academicYearId: string | undefined,
) {
  const today = schoolToday(useSettings().timezone)
  const enabled = !!schoolId && !!academicYearId

  // The server counts both figures the way the Students and Classrooms pages
  // do: enrollments of the year that are enrolled, and the year's open
  // classrooms. Enrollment and classrooms change on user action, not on a
  // clock, so there is no polling; mutations invalidate this key.
  const dashboard = useQuery<AcademicsOverviewResponse, Error>({
    queryKey: homeKeys.overview(schoolId!, academicYearId!, today),
    queryFn: () => getAcademicsOverview(schoolId!, academicYearId!, today),
    enabled,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 2,
    retryDelay,
  })

  // The year's enrollment summary is the same server count, so it can stand
  // in. A list of classrooms can't: a capped page is not a total.
  const enrollment = useQuery<EnrollmentSummaryResponse, Error>({
    queryKey: homeKeys.enrollmentFallback(schoolId!, academicYearId!),
    queryFn: () => getEnrollmentSummary(schoolId!, academicYearId!),
    enabled: enabled && dashboard.isError,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 2,
    retryDelay,
  })

  useEffect(() => {
    if (dashboard.isError) debugLog('snapshot', 'overview failed; enrolled count from the enrollment summary')
  }, [dashboard.isError])

  return {
    totalEnrolled: dashboard.data?.enrollment?.totalEnrolled ?? enrollment.data?.totalEnrolled ?? null,
    activeSections: dashboard.data?.activeSectionsCount ?? null,
    enrolledFailed: dashboard.isError && enrollment.isError,
    sectionsFailed: dashboard.isError,
    isLoading: dashboard.isLoading || enrollment.isLoading,
    refetch: dashboard.refetch,
  }
}

// ============================================================================
// HOOK: useHomeAlerts — V2 with detailed context
// ============================================================================

export interface HomeAlert {
  id: string
  severity: 'critical' | 'warning'
  title: string
  description: string
  count?: number
  href: string
  module: 'academics' | 'finance'
}

export function useHomeAlerts(
  schoolId: string | null,
  academicYearId: string | undefined,
  financeSummary: {
    overdue?: number
    collectionRate?: number
    overdueCount?: number
  } | undefined,
  todayAttendanceRate: number | null,
  trendAvg: number | null,
  enabled: boolean,
) {
  const settings = useSettings()
  const { formatShort } = useCurrency(settings)
  const today = schoolToday(settings.timezone)
  const startDate = addIsoDays(today, -90)

  // Attendance data is teacher-driven (only changes when a roll is submitted), so
  // background polling produces network noise without freshness gain. React Query
  // already revalidates whenever the user navigates back to Home after staleTime,
  // and explicit mutations can invalidate this key when needed.
  const attendanceQuery = useQuery<AttendanceAlertItem[], Error>({
    queryKey: homeKeys.alerts(schoolId!, academicYearId!),
    queryFn: () =>
      getAttendanceAlerts(schoolId!, academicYearId!, 90, startDate, today),
    enabled: enabled && !!schoolId && !!academicYearId,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    retryDelay,
  })

  const alerts = useMemo<HomeAlert[]>(() => {
    const items: HomeAlert[] = []

    // Finance overdue alert (show first — critical if overdue > 0)
    if (financeSummary?.overdue != null && financeSummary.overdue > 0) {
      const overdueAmount = formatShort(financeSummary.overdue)
      const rate = financeSummary.collectionRate ?? 0
      items.push({
        id: 'finance-overdue',
        severity: 'critical',
        title: `Overdue invoices — ${overdueAmount} uncollected`,
        description: `Collection rate is ${rate.toFixed(1)}%. Outstanding overdue amount requires follow-up.`,
        href: '/finance/billing',
        module: 'finance',
      })
    }

    // Attendance alert
    if (attendanceQuery.data) {
      const belowThreshold = attendanceQuery.data.filter(
        (a) => a.attendanceRate < ATTENDANCE_THRESHOLD,
      ).length

      if (belowThreshold > 0) {
        const rateStr = todayAttendanceRate != null ? ` — today ${todayAttendanceRate.toFixed(1)}%` : ''
        const avgStr = trendAvg != null ? `, 30-day avg ${trendAvg.toFixed(0)}%` : ''
        items.push({
          id: 'attendance-critical',
          severity: 'warning',
          title: `${belowThreshold} student${belowThreshold !== 1 ? 's' : ''} below ${ATTENDANCE_THRESHOLD}% attendance`,
          description: `Attendance requires intervention${rateStr}${avgStr}.`,
          count: belowThreshold,
          href: '/academics/classrooms?tab=attendance',
          module: 'academics',
        })
      }
    }

    return items
  }, [attendanceQuery.data, financeSummary, todayAttendanceRate, trendAvg, formatShort])

  return {
    alerts,
    alertCount: alerts.length,
    isLoading: attendanceQuery.isLoading,
  }
}

// ============================================================================
// HOOK: useHomeAttendanceTrend — 30-day chart data
// ============================================================================

export interface TrendPoint {
  date: string
  displayDate: string
  rate: number
  present: number
  absent: number
  total: number
}

export function useHomeAttendanceTrend(
  schoolId: string | null,
  enabled: boolean = true,
) {
  const today = schoolToday(useSettings().timezone)
  const startDate = addIsoDays(today, -30)

  // 30-day rolling trend; sparse data that doesn't shift within a 5-minute window.
  const query = useQuery<DailyAttendanceSummary[], Error>({
    queryKey: homeKeys.trend(schoolId!),
    queryFn: () => getAttendanceTrend(schoolId!, startDate, today),
    enabled: enabled && !!schoolId,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    retryDelay,
  })

  const chartData = useMemo<TrendPoint[]>(() => {
    if (!query.data) return []
    return query.data.map((d) => {
      const dateObj = new Date(d.date)
      return {
        date: d.date,
        displayDate: `${dateObj.getMonth() + 1}/${dateObj.getDate()}`,
        rate: d.attendanceRate,
        present: d.present,
        absent: d.absent,
        total: d.totalStudents,
      }
    })
  }, [query.data])

  const summary = useMemo(() => {
    if (chartData.length === 0) return null
    const rates = chartData.map((d) => d.rate)
    return {
      min: Math.min(...rates),
      max: Math.max(...rates),
      avg: rates.reduce((a, b) => a + b, 0) / rates.length,
    }
  }, [chartData])

  return { chartData, summary, isLoading: query.isLoading, isError: query.isError }
}

// ============================================================================
// HOOK: useFinanceSummary — Extended for V2
// Ticket 1.9: Removed `as any` — uses proper DashboardSummary type
// ============================================================================

export interface FeeTypeBreakdown {
  totalAmount: number
  collectedAmount: number
  invoiceCount: number
}

export interface FinanceSummaryData {
  totalInvoiced: number
  totalCollected: number
  outstanding: number
  overdue: number
  collectionRate: number
  byFeeType?: Record<string, FeeTypeBreakdown>
  recentPayments?: Array<{
    id: string
    amount: number
    gateway: string
    status: string
    receiptNumber?: string
    paidAt?: string
    createdAt: string
  }>
}

export function useFinanceSummary(schoolId: string | null) {
  const query = useDashboardSummary(schoolId ?? '')

  const data = useMemo<FinanceSummaryData | null>(() => {
    if (!query.data) return null
    const d: DashboardSummary = query.data
    return {
      totalInvoiced: d.totalInvoiced ?? 0,
      totalCollected: d.totalCollected ?? 0,
      outstanding: d.outstanding ?? 0,
      overdue: d.overdue ?? 0,
      collectionRate: d.collectionRate ?? 0,
      byFeeType: Array.isArray(d.byFeeType)
        ? Object.fromEntries(
            d.byFeeType.map((f) => [
              f.feeType,
              {
                totalAmount: f.totalAmount ?? 0,
                collectedAmount: f.collectedAmount ?? 0,
                invoiceCount: f.invoiceCount ?? 0,
              },
            ])
          )
        : undefined,
      recentPayments: d.recentPayments,
    }
  }, [query.data])

  return {
    data,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  }
}

// ============================================================================
// HOOK: useHomeTeacherSections — Teacher's assigned sections
// Ticket 1.4: query key now includes academicYearId
// ============================================================================

export function useHomeTeacherSections(
  schoolId: string | null,
  academicYearId: string | undefined,
) {
  const query = useQuery({
    queryKey: homeKeys.teacherSections(schoolId!, academicYearId),
    queryFn: () => getTeacherSections(schoolId!, academicYearId),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retryDelay,
  })

  const sections = useMemo<TeacherSectionItem[]>(
    () => query.data?.items ?? [],
    [query.data],
  )

  return {
    sections,
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

// ============================================================================
// HOOK: useClassroomsToday — today's attendance, per classroom
// ============================================================================

function useAttendanceOverview(
  schoolId: string | null,
  academicYearId: string | undefined,
) {
  const today = schoolToday(useSettings().timezone)
  return useQuery<AttendanceOverviewResponse, Error>({
    queryKey: homeKeys.attendanceOverview(schoolId!, academicYearId!, today),
    queryFn: () => getAttendanceOverview(schoolId!, academicYearId!, today),
    enabled: !!schoolId && !!academicYearId,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 2,
    retryDelay,
  })
}

function useYearClassrooms(
  schoolId: string | null,
  academicYearId: string | undefined,
) {
  return useQuery<TeacherSectionItem[], Error>({
    queryKey: homeKeys.classrooms(schoolId!, academicYearId!),
    queryFn: () => getYearClassrooms(schoolId!, academicYearId!),
    enabled: !!schoolId && !!academicYearId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 2,
    retryDelay,
  })
}

/**
 * The attendance overview with its classrooms narrowed to the year's open
 * classrooms that are expected today, the set Classrooms › Attendance counts.
 * `sections` is undefined while either read is pending; when the classroom
 * list can't be read, the overview's own list stands.
 */
function useClassroomsToday(
  schoolId: string | null,
  academicYearId: string | undefined,
) {
  const overview = useAttendanceOverview(schoolId, academicYearId)
  const classrooms = useYearClassrooms(schoolId, academicYearId)
  const sections = useMemo<SectionCompletionItem[] | undefined>(() => {
    const all = overview.data?.sectionCompletion?.sections
    if (!all || (!classrooms.data && !classrooms.isError)) return undefined
    const open = classrooms.data ? new Set(classrooms.data.map((c) => c.sectionId)) : null
    return all.filter((s) => s.expected !== false && (!open || open.has(s.sectionId)))
  }, [overview.data, classrooms.data, classrooms.isError])
  return { overview, classrooms, sections }
}

export interface TodayAttendance {
  status: 'loading' | 'failed' | 'no_school' | 'ready'
  /** Classrooms whose whole roster is marked today. */
  taken: number
  /** Classrooms expected to take attendance today. */
  total: number
  /** Present among the students marked so far; null until someone is marked. */
  rate: number | null
}

/**
 * The server's daily rate is over every enrolled student, so a half-marked
 * morning read as poor attendance. The Attendance page shows the share present
 * among the students marked; this recovers it from the same policy-weighted
 * count. The server rounds its rate to two decimals, so a count of whole and
 * half days is snapped back to the one it came from.
 */
function markedRate(summary: Pick<DailyAttendanceSummary, 'attendanceRate' | 'totalStudents' | 'totalRecorded'>): number | null {
  if (!(summary.totalRecorded > 0)) return null
  const raw = (summary.attendanceRate * summary.totalStudents) / 100
  const half = Math.round(raw * 2) / 2
  const attending = Math.abs(raw - half) <= summary.totalStudents / 20000 ? half : raw
  return Math.min(100, Math.round((attending / summary.totalRecorded) * 1000) / 10)
}

/** One source for today's attendance on Home: the attendance overview, over the classrooms Classrooms counts. */
export function useTodayAttendance(
  schoolId: string | null,
  academicYearId: string | undefined,
): TodayAttendance {
  const { overview: { data, isError }, sections } = useClassroomsToday(schoolId, academicYearId)
  const empty = { taken: 0, total: 0, rate: null }
  if (isError || data?.sectionCompletion?.unavailable) return { status: 'failed', ...empty }
  if (!data || !sections) return { status: 'loading', ...empty }
  if (data.isInstructionalDay === false) return { status: 'no_school', ...empty }
  return {
    status: 'ready',
    taken: sections.filter((s) => s.isComplete).length,
    total: sections.length,
    rate: data.todaySummary ? markedRate(data.todaySummary) : null,
  }
}

// ============================================================================
// HOOK: useSectionAttendanceItems — Real section attendance from overview API
// ============================================================================

export function useSectionAttendanceItems(
  schoolId: string | null,
  academicYearId: string | undefined,
): { sections: SectionAttendanceItem[]; isLoading: boolean } {
  const { overview, classrooms, sections } = useClassroomsToday(schoolId, academicYearId)

  const items = useMemo<SectionAttendanceItem[]>(() => {
    if (sections) {
      return sections.map((s) => ({
        sectionId: s.sectionId,
        name: s.courseName
          ? `${s.sectionNumber} — ${s.courseName}`
          : s.sectionNumber,
        status: s.recordedCount > 0
          ? (s.recordedCount >= s.studentCount ? 'taken' as const : 'partial' as const)
          : 'pending' as const,
        studentCount: s.studentCount,
        recordedCount: s.recordedCount,
      }))
    }

    // The overview failed: the classrooms without today's status.
    return (overview.isError ? (classrooms.data ?? []) : []).slice(0, 8).map((s) => ({
      sectionId: s.sectionId,
      name: s.courseName
        ? `${s.sectionNumber} — ${s.courseName}`
        : s.sectionNumber,
      status: 'pending' as const,
      studentCount: s.currentEnrollment,
      recordedCount: 0,
    }))
  }, [sections, overview.isError, classrooms.data])

  return {
    sections: items,
    isLoading: !!schoolId && !!academicYearId && !sections && (!overview.isError || classrooms.isLoading),
  }
}

// ============================================================================
// HOOK: useRecentActivityItems — Build activity feed from finance data
// ============================================================================

export function useRecentActivityItems(
  financeSummary: FinanceSummaryData | null,
  financeLoading: boolean,
): { items: ActivityItem[]; isLoading: boolean } {
  const settings = useSettings()
  const { formatShort } = useCurrency(settings)
  const items = useMemo<ActivityItem[]>(() => {
    if (!financeSummary) return []
    const feed: ActivityItem[] = []

    // Add recent payments
    if (financeSummary.recentPayments) {
      for (const p of financeSummary.recentPayments.slice(0, 5)) {
        feed.push({
          id: p.id,
          text: `Payment received — ${formatShort(p.amount)} ${p.gateway}`,
          timestamp: formatRelativeTime(p.paidAt || p.createdAt),
          type: 'payment',
        })
      }
    }

    // Add overdue alert if applicable
    if (financeSummary.overdue > 0) {
      feed.push({
        id: 'overdue-auto',
        text: `Outstanding overdue amount — ${formatShort(financeSummary.overdue)}`,
        timestamp: 'Auto-detected by system',
        type: 'overdue',
      })
    }

    // Sort by most recent first (payments have timestamps)
    return feed.slice(0, 5)
  }, [financeSummary, formatShort])

  return { items, isLoading: financeLoading }
}

// ============================================================================
// HOOK: useOnlineStatus — Ticket 4.2
// Tracks browser online/offline state for stale data banner
// ============================================================================

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  return isOnline
}

// ============================================================================
// HOOK: useDayChangeDetection — Ticket 4.4
// Detects when the day rolls over and invalidates stale date-based queries
// ============================================================================

export function useDayChangeDetection() {
  const queryClient = useQueryClient()
  const timeZone = useSettings().timezone
  const cachedDateRef = useRef(schoolToday(timeZone))

  useEffect(() => {
    const interval = setInterval(() => {
      const current = schoolToday(timeZone)
      if (current !== cachedDateRef.current) {
        debugLog('day-change', `Day changed: ${cachedDateRef.current} → ${current}`)
        cachedDateRef.current = current
        // Invalidate all home queries since many are date-dependent
        queryClient.invalidateQueries({ queryKey: homeKeys.all })
      }
    }, 60_000) // Check every 60 seconds

    return () => clearInterval(interval)
  }, [queryClient, timeZone])
}
