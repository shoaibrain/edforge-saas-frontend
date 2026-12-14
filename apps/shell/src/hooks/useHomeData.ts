/**
 * Home Page Data Hooks — V2
 *
 * React Query hooks for the home page command center.
 * Orchestrates parallel data fetching from academics and finance APIs.
 *
 * Debug mode: set `localStorage.setItem('edforge-debug', 'true')` to enable
 * console logging for query strategies, fallback states, and data consistency.
 */

import { SCHOOL_READ_STALE_MS } from '@edforge/api-client/school-reads'
import { useEffect, useMemo } from 'react'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { isCode, isRefusal, retryTransient } from '@edforge/api-client/errors'
import { readApiError } from '@edforge/api-client'
import { isSchoolLead, useAcadFlag } from '@edforge/abac'
import { owedSummary, useDashboardSummary, yearMoneyOf, type OwedSummary, type YearMoney } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { staffCantSignInFromSummary, type DashboardSummary } from '@edforge/types'
import { LOW_ATTENDANCE_THRESHOLD, ATTENDANCE_TREND_DAYS } from '@edforge/config/attendance'
import { academicYearLabel, addIsoDays, localDigits, schoolDateParts, schoolToday, type AcademicYearForLabel } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { apiGet } from '../lib/api'
import { useSettings } from '../lib/shell-context'
import { useAuthStore } from '../stores/auth.store'
import {
  getAcademicsOverview,
  getEnrollmentSummary,
  getLowAttendanceCount,
  getAttendanceTrend,
  getAttendanceOverview,
  getClosedExams,
  getCurrentAcademicYear,
  currentAcademicYearKey,
  getStaffSummary,
  getExamsMarksProgress,
  getMyStudentsTotal,
  getUpcoming,
  getExamMarksSummary,
  getTeacherSections,
  getYearClassrooms,
  type AcademicsOverviewResponse,
  type EnrollmentSummaryResponse,
  type LowAttendanceCount,
  type AttendanceOverviewResponse,
  type DailyAttendanceSummary,
  type SectionCompletionItem,
  type TeacherSectionItem,
  type YearClassroom,
  classroomsWithoutClasswork,
  classroomName,
} from '../services/home.service'
import { classesToday, effectiveAttendanceMode, examResultsReady, type CalendarAhead } from '../lib/today-cards'
import type { AttendancePolicy, StaffSummaryDto } from '@aibrains/shared-types'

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

/** Money as Home shows it: "NPR 1.5 lakh", or "रू १.५ लाख" in Nepali, the same formatter Finance uses. */
export function useShortMoney(): (amount: number) => string {
  const settings = useSettings()
  const { i18n } = useTranslation('dashboard')
  return useCurrency(settings, { platformLanguage: i18n.language }).formatShort
}

/** The school year as money labels name it: "2083", in the UI language's digits. */
export function useHomeYearLabel(year: AcademicYearForLabel | null | undefined): string {
  const settings = useSettings()
  const { i18n } = useTranslation('dashboard')
  return localDigits(academicYearLabel(year, settings?.calendarSystem), i18n.language)
}

/** A percentage with one decimal, in the UI language's digits. */
export function formatRate(rate: number, language: string): string {
  return localDigits(rate.toFixed(1), language)
}

// ============================================================================
// QUERY KEYS
// ============================================================================

export const homeKeys = {
  all: ['home'] as const,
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
  closedExams: (schoolId: string, yearId: string) =>
    [...homeKeys.all, 'closed-exams', schoolId, yearId] as const,
}

// ============================================================================
// HOOK: useHomeAcademicYear
// ============================================================================

// The current AY changes once per year. Background polling here is pure noise —
// the value React Query already has is correct for the entire session.
const currentYearQuery = (schoolId: string | null) =>
  queryOptions({
    queryKey: currentAcademicYearKey(schoolId!),
    queryFn: () => getCurrentAcademicYear(schoolId!),
    staleTime: SCHOOL_READ_STALE_MS,
    refetchOnWindowFocus: false,
    retryDelay,
  })

export function useHomeAcademicYear(schoolId: string | null) {
  return useQuery({ ...currentYearQuery(schoolId), enabled: !!schoolId })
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
    retry: retryTransient(2),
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
    retry: retryTransient(2),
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
    enrolledRefused: isRefusal(dashboard.error) && isRefusal(enrollment.error),
    sectionsRefused: isRefusal(dashboard.error),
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
  description?: string
  count?: number
  href: string
  module: 'academics' | 'finance'
}

/** Where "View students" lands: the Students list narrowed to its low-attendance check. */
const LOW_ATTENDANCE_STUDENTS_HREF = '/academics/students?check=low_attendance'

export function useHomeAlerts(
  schoolId: string | null,
  academicYearId: string | undefined,
  financeSummary: {
    overdue?: number
    collectionRate?: number | null
    overdueCount?: number
  } | undefined,
  todayAttendanceRate: number | null,
  trendAvg: number | null,
  enabled: boolean,
) {
  const settings = useSettings()
  const { t, i18n } = useTranslation('dashboard')
  const language = i18n.language
  const formatShort = useShortMoney()
  const today = schoolToday(settings.timezone)
  // Not yet term to date (S3-01): the terms would cost /home a request over its budget; see ATTENDANCE_TREND_DAYS.
  const startDate = addIsoDays(today, -ATTENDANCE_TREND_DAYS)

  // Attendance data is teacher-driven (only changes when a roll is submitted), so
  // background polling produces network noise without freshness gain. React Query
  // already revalidates whenever the user navigates back to Home after staleTime,
  // and explicit mutations can invalidate this key when needed.
  const attendanceQuery = useQuery<LowAttendanceCount, Error>({
    queryKey: homeKeys.alerts(schoolId!, academicYearId!),
    queryFn: () =>
      getLowAttendanceCount(schoolId!, academicYearId!, LOW_ATTENDANCE_THRESHOLD, startDate, today),
    enabled: enabled && !!schoolId && !!academicYearId,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    retryDelay,
  })

  const alerts = useMemo<HomeAlert[]>(() => {
    const items: HomeAlert[] = []

    // Finance overdue alert (show first — critical if overdue > 0)
    if (financeSummary?.overdue != null && financeSummary.overdue > 0) {
      items.push({
        id: 'finance-overdue',
        severity: 'critical',
        title: t('homeV2.alerts.overdueTitle', { amount: formatShort(financeSummary.overdue) }),
        description: financeSummary.collectionRate != null ? t('homeV2.alerts.overdueDescription', { rate: formatRate(financeSummary.collectionRate, language) }) : t('homeV2.alerts.overdueNoRate'),
        href: '/finance/payments',
        module: 'finance',
      })
    }

    const low = attendanceQuery.data
    if (low && low.total > 0) {
      const context = [
        todayAttendanceRate != null && t('homeV2.alerts.todayRate', { rate: formatRate(todayAttendanceRate, language) }),
        trendAvg != null && t('homeV2.alerts.averageRate', { rate: formatRate(trendAvg, language), days: localDigits(ATTENDANCE_TREND_DAYS, language) }),
      ].filter(Boolean)
      items.push({
        id: 'attendance-critical',
        severity: 'warning',
        title: t(low.partial ? 'homeV2.alerts.lowAttendanceAtLeast' : 'homeV2.alerts.lowAttendance', {
          count: low.total,
          students: localDigits(low.total, language),
          threshold: localDigits(LOW_ATTENDANCE_THRESHOLD, language),
          days: localDigits(ATTENDANCE_TREND_DAYS, language),
        }),
        description: context.length > 0 ? context.join(' · ') : undefined,
        count: low.total,
        href: LOW_ATTENDANCE_STUDENTS_HREF,
        module: 'academics',
      })
    }

    return items
  }, [attendanceQuery.data, financeSummary, todayAttendanceRate, trendAvg, formatShort, t, language])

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
  rate: number | null
  present: number
  absent: number
  total: number
}

export function useHomeAttendanceTrend(
  schoolId: string | null,
  enabled: boolean = true,
) {
  const timeZone = useSettings().timezone
  const language = useTranslation().i18n.language
  const today = schoolToday(timeZone)
  const startDate = addIsoDays(today, -ATTENDANCE_TREND_DAYS)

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
    return query.data.map((d) => ({
      date: d.date,
      displayDate: schoolDateParts(d.date, 'monthDay', { language, timeZone })?.primary ?? d.date,
      rate: d.attendanceRate,
      present: d.present,
      absent: d.absent,
      total: d.totalStudents,
    }))
  }, [query.data, language, timeZone])

  const summary = useMemo(() => {
    const rates = chartData.map((d) => d.rate).filter((r): r is number => r != null)
    if (rates.length === 0) return null
    return {
      min: Math.min(...rates),
      max: Math.max(...rates),
      avg: rates.reduce((a, b) => a + b, 0) / rates.length,
    }
  }, [chartData])

  return { chartData, summary, isLoading: query.isLoading, isError: query.isError, isRefused: isRefusal(query.error) }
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
  /** The year's billed, collected and owed-by-age, as Finance shows them. */
  year: YearMoney
  /** Owed, late by age, previous dues and paid so far: the one model Finance and Student accounts read (L-1). */
  owed: OwedSummary
  totalInvoiced: number
  totalCollected: number
  outstanding: number
  overdue: number
  collectionRate: number | null
  byFeeType?: Record<string, FeeTypeBreakdown>
  /** The year's invoices owed, by how long past due; `minDays` 1 and up are overdue. */
  aging: Array<{ minDays: number; count: number; amount: number; accountCount?: number }>
  /** Student accounts more than 30 days overdue (`overdueAccounts.over30`). Absent from older servers. */
  accountsOver30?: number
  /** Open invoices falling due in the school's next seven days (`agingDueNext7Days`). Absent from older servers. */
  dueNext7Days?: DashboardSummary['agingDueNext7Days']
  recentPayments?: Array<{
    id: string
    amount: number
    gateway: string
    status: string
    receiptNumber?: string
    paidAt?: string
    createdAt: string
    studentName?: string
  }>
  /** Today's collections by gateway; see `DashboardSummary.cashToday`. Absent from older servers. */
  cashToday?: DashboardSummary['cashToday']
}

/**
 * One school's school year, from the read Finance's overview makes (the
 * dashboard summary with `academicYear`, so the two share a cache entry).
 * Without the year name it waits rather than reading every year's invoices.
 */
export function useFinanceSummary(schoolId: string | null, academicYear: string | undefined) {
  const query = useDashboardSummary(schoolId ?? '', { academicYear }, { enabled: !!academicYear })

  const data = useMemo<FinanceSummaryData | null>(() => {
    if (!query.data) return null
    const d: DashboardSummary = query.data
    return {
      year: yearMoneyOf(d),
      owed: owedSummary(d),
      totalInvoiced: d.totalInvoiced ?? 0,
      totalCollected: d.totalCollected ?? 0,
      outstanding: d.outstanding ?? 0,
      overdue: d.overdue ?? 0,
      collectionRate: d.collectionRate ?? null,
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
      aging: d.agingReport ?? [],
      accountsOver30: d.overdueAccounts?.over30,
      dueNext7Days: d.agingDueNext7Days,
      recentPayments: d.recentPayments,
      cashToday: d.cashToday,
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

const teacherSectionsQuery = (schoolId: string | null, academicYearId: string | undefined) =>
  queryOptions({
    queryKey: homeKeys.teacherSections(schoolId!, academicYearId),
    queryFn: () => getTeacherSections(schoolId!, academicYearId),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retryDelay,
  })

export function useHomeTeacherSections(
  schoolId: string | null,
  academicYearId: string | undefined,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const query = useQuery({ ...teacherSectionsQuery(schoolId, academicYearId), enabled: enabled && !!schoolId })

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

const attendanceOverviewQuery = (schoolId: string | null, academicYearId: string | undefined, today: string) =>
  queryOptions<AttendanceOverviewResponse, Error>({
    queryKey: homeKeys.attendanceOverview(schoolId!, academicYearId!, today),
    queryFn: () => getAttendanceOverview(schoolId!, academicYearId!, today),
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
    retryDelay,
  })

const yearClassroomsQuery = (schoolId: string | null, academicYearId: string | undefined) =>
  queryOptions<YearClassroom[], Error>({
    queryKey: homeKeys.classrooms(schoolId!, academicYearId!),
    queryFn: ({ signal }) => getYearClassrooms(schoolId!, academicYearId!, signal),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
    retryDelay,
  })

function useAttendanceOverview(
  schoolId: string | null,
  academicYearId: string | undefined,
) {
  const today = schoolToday(useSettings().timezone)
  return useQuery({ ...attendanceOverviewQuery(schoolId, academicYearId, today), enabled: !!schoolId && !!academicYearId })
}

/**
 * Today's attendance by grade (Round 4, C-01), from the day's attendance
 * overview the attendance card already reads: no request of its own. Null
 * while unknown, on a day off, or from a server that does not count grades.
 */
export function useTodayByGrade(schoolId: string | null, academicYearId: string | undefined) {
  const { data } = useAttendanceOverview(schoolId, academicYearId)
  if (!data || data.isInstructionalDay === false) return null
  return data.todaySummary?.byGradeLevel ?? null
}

function useYearClassrooms(
  schoolId: string | null,
  academicYearId: string | undefined,
) {
  return useQuery({ ...yearClassroomsQuery(schoolId, academicYearId), enabled: !!schoolId && !!academicYearId })
}

/** The year's open classrooms, the rule Today counts by; null until read or when the read failed. */
export function useYearClassroomCount(schoolId: string | null, academicYearId: string | undefined): number | null {
  const { data } = useYearClassrooms(schoolId, academicYearId)
  return data ? data.length : null
}

/**
 * Classrooms with no classwork this term (#1628 R4B-2), from the same year
 * classroom read attendance uses: no request of its own. `own` narrows it to
 * the person's classrooms. Undefined while the read is pending, null when no
 * classroom's classwork is known.
 */
export function useClassroomsWithoutClasswork(
  schoolId: string | null,
  academicYearId: string | undefined,
  own?: readonly string[],
): number | null | undefined {
  const { data, isError } = useYearClassrooms(schoolId, academicYearId)
  const key = own?.join(',')
  return useMemo(() => {
    if (isError) return null
    if (!data) return undefined
    return classroomsWithoutClasswork(data, own ? new Set(own) : undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `own` by value
  }, [data, isError, key])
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
  const sections = useMemo(
    () => classroomsDueToday(overview.data, classrooms.data, classrooms.isError),
    [overview.data, classrooms.data, classrooms.isError],
  )
  return { overview, classrooms, sections }
}

/**
 * The overview's classrooms narrowed to the year's open classrooms that are
 * expected today. Undefined while either read is pending; when the classroom
 * list can't be read, the overview's own list stands.
 */
export function classroomsDueToday(
  overview: AttendanceOverviewResponse | undefined,
  classrooms: YearClassroom[] | undefined,
  classroomsFailed: boolean,
): SectionCompletionItem[] | undefined {
  const all = overview?.sectionCompletion?.sections
  if (!all || (!classrooms && !classroomsFailed)) return undefined
  const open = classrooms ? new Set(classrooms.map((c) => c.sectionId)) : null
  return all.filter((s) => s.expected !== false && (!open || open.has(s.sectionId)))
}

export interface TodayAttendance {
  status: 'loading' | 'refused' | 'failed' | 'no_school' | 'ready'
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
export function markedRate(summary: Pick<DailyAttendanceSummary, 'attendanceRate' | 'totalStudents' | 'totalRecorded' | 'markedRate'>): number | null {
  if (summary.markedRate !== undefined) return summary.markedRate
  if (!(summary.totalRecorded > 0) || summary.attendanceRate == null) return null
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
  const { overview: { data, error, isError }, sections } = useClassroomsToday(schoolId, academicYearId)
  return readTodayAttendance(data, error, isError, sections)
}

/** Today's attendance from the overview and the classrooms due today; shared by Home and the Schools hub. */
export function readTodayAttendance(
  data: AttendanceOverviewResponse | undefined,
  error: unknown,
  isError: boolean,
  sections: SectionCompletionItem[] | undefined,
): TodayAttendance {
  const empty = { taken: 0, total: 0, rate: null }
  if (isRefusal(error)) return { status: 'refused', ...empty }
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

export interface TodayAttendanceSummary extends TodayAttendance {
  /** The classrooms still to mark today, by name; empty until ready. */
  notMarked: Array<{ sectionId: string; name: string }>
}

/**
 * Today's attendance with the classrooms still to mark, for the principal's
 * Today and its live strip (#717 I2). A selector over the same overview and
 * classroom reads as `useTodayAttendance`: no new request.
 */
export function useTodayAttendanceSummary(
  schoolId: string | null,
  academicYearId: string | undefined,
): TodayAttendanceSummary {
  const { overview: { data, error, isError }, classrooms, sections } = useClassroomsToday(schoolId, academicYearId)
  return useMemo(() => {
    const today = readTodayAttendance(data, error, isError, sections)
    if (today.status !== 'ready' || !sections) return { ...today, notMarked: [] }
    const byId = new Map((classrooms.data ?? []).map((c) => [c.sectionId, c]))
    const notMarked = sections
      .filter((s) => !s.isComplete)
      .map((s) => ({
        sectionId: s.sectionId,
        name: classroomName({ courseCode: null, ...s, sectionName: byId.get(s.sectionId)?.sectionName }),
      }))
    return { ...today, notMarked }
  }, [data, error, isError, sections, classrooms.data])
}

export interface TodayAttendanceDetail {
  status: TodayAttendance['status']
  /** The classrooms expected to take attendance today, by name; empty until ready. */
  sections: Array<{ sectionId: string; name: string; isComplete: boolean; keepsDailyRegister?: boolean }>
  /** Students marked today of those enrolled, and the share present: the server's count per student per day. */
  students: { marked: number; enrolled: number; rate: number | null; absent?: number } | null
  /** The year's open classrooms; null until read, or when the read failed. */
  classroomsInYear: number | null
  /** Students enrolled across the year's open classrooms; null until read, or when the read failed. */
  studentsInYear: number | null
  /** The policy the overview says it counted the day under; undefined until read, or from an older server. */
  effectiveMode?: AttendancePolicy
}

/**
 * Today's attendance for the phone's Today cards (#756 §6.1, T-1): the same
 * overview and classroom reads as `useTodayAttendance`, no new request, with
 * each classroom's name and register flag and the students marked today.
 */
export function useTodayAttendanceDetail(
  schoolId: string | null,
  academicYearId: string | undefined,
): TodayAttendanceDetail {
  const { overview: { data, error, isError }, classrooms, sections } = useClassroomsToday(schoolId, academicYearId)
  return useMemo(() => {
    const { status } = readTodayAttendance(data, error, isError, sections)
    const classroomsInYear = classrooms.data ? classrooms.data.length : null
    const studentsInYear = classrooms.data ? classrooms.data.reduce((sum, c) => sum + (c.currentEnrollment ?? 0), 0) : null
    const effectiveMode = data?.effectiveMode
    if (status !== 'ready' || !sections) return { status, sections: [], students: null, classroomsInYear, studentsInYear, effectiveMode }
    const byId = new Map((classrooms.data ?? []).map((c) => [c.sectionId, c]))
    const named = sections.map((s) => {
      const room = byId.get(s.sectionId)
      return {
        sectionId: s.sectionId,
        name: classroomName({ courseCode: null, ...s, sectionName: room?.sectionName }),
        isComplete: s.isComplete,
        keepsDailyRegister: s.keepsDailyRegister ?? room?.keepsDailyRegister,
      }
    })
    const summary = data?.todaySummary
    const students = summary && summary.totalStudents > 0
      ? { marked: summary.totalRecorded ?? 0, enrolled: summary.totalStudents, rate: markedRate(summary), absent: summary.absent }
      : null
    return { status, sections: named, students, classroomsInYear, studentsInYear, effectiveMode }
  }, [data, error, isError, sections, classrooms.data])
}

// ============================================================================
// HOOK: useSectionAttendanceItems — Real section attendance from overview API
// ============================================================================

/** A classroom's attendance today, for Today's classroom strip and the teacher's classes. */
export interface SectionAttendanceItem {
  sectionId: string
  name: string
  status: 'taken' | 'partial' | 'pending'
  studentCount?: number
  recordedCount?: number
  /** Students recorded as attending, when the overview counts them. */
  presentCount?: number
  attendanceRate?: number
}

export function useSectionAttendanceItems(
  schoolId: string | null,
  academicYearId: string | undefined,
): { sections: SectionAttendanceItem[]; isLoading: boolean } {
  const { overview, classrooms, sections } = useClassroomsToday(schoolId, academicYearId)

  const items = useMemo<SectionAttendanceItem[]>(() => {
    if (sections) {
      const byId = new Map((classrooms.data ?? []).map((c) => [c.sectionId, c]))
      return sections.map((s) => ({
        sectionId: s.sectionId,
        name: classroomName({ courseCode: null, ...s, sectionName: byId.get(s.sectionId)?.sectionName }),
        status: s.recordedCount > 0
          ? (s.recordedCount >= s.studentCount ? 'taken' as const : 'partial' as const)
          : 'pending' as const,
        studentCount: s.studentCount,
        recordedCount: s.recordedCount,
        ...(s.presentCount !== undefined && { presentCount: s.presentCount }),
      }))
    }

    // The overview failed: the classrooms without today's status.
    return (overview.isError ? (classrooms.data ?? []) : []).slice(0, 8).map((s) => ({
      sectionId: s.sectionId,
      name: classroomName(s),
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
// THE DOCK'S BADGES (#756 §4.5, §11): what Today already loaded, plus one read
// ============================================================================

/**
 * Today's classrooms not marked yet, from the reads Today already made: the
 * dock adds no request (§11), so the count is unknown (undefined) until Today
 * has loaded it. It counts the classes Today counts, under the school's
 * policy (T-1): a once-a-day school counts only its register classrooms.
 * `school`: the leader's count, unknown when a once-a-day school has marked
 * no classroom as one, as Today's own figure is; `mine`: only the teacher's
 * own, as the teacher's Today keeps them. `inferred` is the school's mode
 * as the shell infers it; the overview's own `effectiveMode` wins when sent.
 */
export function useClassesNotMarkedCount(schoolId: string | null, whose: 'school' | 'mine' | null, inferred: AttendancePolicy): number | undefined {
  const today = schoolToday(useSettings().timezone)
  const year = useQuery({ ...currentYearQuery(schoolId), enabled: false }).data
  const yearId = year?.yearId
  const overview = useQuery({ ...attendanceOverviewQuery(schoolId, yearId, today), enabled: false })
  const classrooms = useQuery({ ...yearClassroomsQuery(schoolId, yearId), enabled: false })
  const mine = useQuery({ ...teacherSectionsQuery(schoolId, yearId), enabled: false }).data
  return useMemo(() => {
    if (!schoolId || !whose) return undefined
    const due = classroomsDueToday(overview.data, classrooms.data, classrooms.isError)
    if (readTodayAttendance(overview.data, overview.error, overview.isError, due).status !== 'ready' || !due) return undefined
    const mode = effectiveAttendanceMode(overview.data?.effectiveMode, inferred)
    const rooms = new Map((classrooms.data ?? []).map((c) => [c.sectionId, c]))
    // Only the count is used, so no name is needed.
    const sections = due.map((s) => ({ ...s, name: '', keepsDailyRegister: s.keepsDailyRegister ?? rooms.get(s.sectionId)?.keepsDailyRegister }))
    if (whose === 'school') return classesToday(sections, mode)?.notMarked.length
    if (!mine) return undefined
    // The teacher's Today: with no classroom marked as a register, the overview's own list stands.
    const register = sections.filter((s) => s.keepsDailyRegister === true)
    const counted = mode === 'daily_presence' && register.length > 0 ? register : sections
    const own = new Set(mine.items.map((s) => s.sectionId))
    return counted.filter((s) => !s.isComplete && own.has(s.sectionId)).length
  }, [schoolId, whose, inferred, overview.data, overview.error, overview.isError, classrooms.data, classrooms.isError, mine])
}

const CALENDAR_AHEAD_DAYS = 30

/**
 * The next month of the school calendar for leader Today (R4B-9): its blocks,
 * exams and today's staff leave, one read. Coming up and Staff away are made
 * from it; a 404 (no current year) answers nothing ahead.
 */
export function useCalendarAhead(schoolId: string | null, enabled: boolean, today: string): { data: CalendarAhead | undefined; isLoading: boolean } {
  const query = useQuery({
    queryKey: ['home', 'calendar-ahead', schoolId, today] as const,
    queryFn: async (): Promise<CalendarAhead> => {
      try {
        return await apiGet<CalendarAhead>('/academics/attendance/school-calendar', {
          schoolId: schoolId!,
          from: today,
          to: addIsoDays(today, CALENDAR_AHEAD_DAYS),
          include: 'blocks,exams,leave',
        })
      } catch (err) {
        if (readApiError(err).status === 404) return {}
        throw err
      }
    },
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
    retryDelay,
  })
  return { data: query.data, isLoading: query.isLoading && enabled }
}

/**
 * Exam results ready to publish (#756 §6.1 Exams card and Needs you row):
 * the year's closed exams whose results are generated, the rule the Exams
 * list's "Ready to publish" uses. One read with Today's second wave, for those
 * who can see exams. `data` is undefined until read, or when the read failed.
 */
export function useExamResultsReady(
  schoolId: string | null,
  academicYearId: string | undefined,
  enabled: boolean,
): { data: { count: number; exam: string | null } | undefined; isLoading: boolean } {
  const query = useQuery({
    queryKey: homeKeys.closedExams(schoolId!, academicYearId!),
    queryFn: () => getClosedExams(schoolId!, academicYearId!),
    enabled: enabled && !!schoolId && !!academicYearId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
    retryDelay,
    select: (list) => examResultsReady(list.items ?? []),
  })
  return { data: query.data, isLoading: query.isLoading }
}

/**
 * Exam results ready to publish for the dock's Exams badge, from Today's read
 * of the year's closed exams (`useExamResultsReady`). No request of its own.
 */
export function useExamsToPublishCount(schoolId: string | null, enabled: boolean): number | undefined {
  const yearId = useQuery({ ...currentYearQuery(schoolId), enabled: false }).data?.yearId
  const ready = useQuery({
    queryKey: homeKeys.closedExams(schoolId ?? '', yearId ?? ''),
    queryFn: () => getClosedExams(schoolId!, yearId!),
    enabled: false,
    select: (list) => examResultsReady(list.items ?? []).count,
  }).data
  return enabled && !!yearId ? ready : undefined
}

/** The key People's and Academics' own staff summary reads use, so the three share one entry. */
export const staffSummaryKey = (schoolId: string) => ['staff', 'summary', schoolId] as const

/**
 * Staff on the school's list who can't sign in: no login, invited, or login
 * off (`GET /staff/summary`). One small read with the first wave, for the
 * school's leaders only, since the server refuses anyone else
 * (STAFF_SUMMARY_RESTRICTED, never retried). With `fetch` false it only
 * reads what that read left in the cache (the rail and the sidebar, S7-09).
 */
export function useStaffCantSignIn(schoolId: string | null, enabled: boolean, fetch = true): number | undefined {
  const lead = isSchoolLead(useAuthStore((s) => s.user), schoolId)
  const allowed = enabled && lead && !!schoolId
  const data = useQuery({
    queryKey: staffSummaryKey(schoolId!),
    queryFn: () => getStaffSummary(schoolId!),
    enabled: fetch && allowed,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: (failures, error) => !isCode(error, 'STAFF_SUMMARY_RESTRICTED') && failures < 2,
    retryDelay,
    select: staffCantSignInFromSummary,
  }).data
  return allowed ? data : undefined
}

/**
 * People on staff at the school from the staff summary's `byRole`: each
 * staff member once, by their role here, counting only those whose
 * employment has not ended (`active`). Nothing from an older server that
 * sends no `byRole`.
 */
export function staffOnStaffFromSummary(summary: Pick<StaffSummaryDto, 'byRole'> | null | undefined): number | undefined {
  if (!summary?.byRole) return undefined
  return Object.values(summary.byRole).reduce((sum, role) => sum + (role?.active ?? 0), 0)
}

/**
 * "24 staff" on the leaders' Today: read from the staff summary Today's own
 * Can't-sign-in read leaves in the cache, so it makes no request.
 */
export function useStaffOnStaff(schoolId: string | null, enabled: boolean): number | undefined {
  const lead = isSchoolLead(useAuthStore((s) => s.user), schoolId)
  const allowed = enabled && lead && !!schoolId
  const data = useQuery({
    queryKey: staffSummaryKey(schoolId!),
    queryFn: () => getStaffSummary(schoolId!),
    enabled: false,
    select: staffOnStaffFromSummary,
  }).data
  return allowed ? data : undefined
}

/**
 * The year's draft invoices not issued yet (`draftTotals`), from the
 * dashboard summary Today and the Finance overview already read for the
 * current year. No request of its own.
 */
export function useDraftInvoiceCount(schoolId: string | null, enabled: boolean): number | undefined {
  const year = useQuery({ ...currentYearQuery(schoolId), enabled: false }).data
  const summary = useDashboardSummary(schoolId ?? '', { academicYear: year?.name }, { enabled: false }).data
  return enabled ? summary?.draftTotals?.count : undefined
}

/**
 * Student accounts with an open invoice more than 30 days past due
 * (`overdueAccounts.over30`), from the same cached dashboard summary as
 * `useDraftInvoiceCount`. No request of its own; unknown until Today has read
 * the summary, and from a server that doesn't send the figure.
 */
export function useAccountsOverdue30Count(schoolId: string | null, enabled: boolean): number | undefined {
  const year = useQuery({ ...currentYearQuery(schoolId), enabled: false }).data
  const summary = useDashboardSummary(schoolId ?? '', { academicYear: year?.name }, { enabled: false }).data
  return enabled ? summary?.overdueAccounts?.over30 : undefined
}

export function useMyStudentsTotal(schoolId: string | null, enabled: boolean): number | null {
  const q = useQuery({
    queryKey: ['home', 'my-students-total', schoolId] as const,
    queryFn: () => getMyStudentsTotal(schoolId!),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
    retryDelay,
  })
  return q.data ?? null
}

/**
 * The teacher's marks to enter (edforge#1770): the in-progress exam with the
 * most marks left, from the exam list's progress and its own summary. Null
 * while acadExamReads is off, the read failed, or nothing is left; undefined
 * while reading.
 */
export function useMarksToEnter(
  schoolId: string | null,
  academicYearId: string | undefined,
  enabled: boolean,
): { exam: string; examId: string; entered: number; total: number; left: number } | null | undefined {
  const on = useAcadFlag('acadExamReads') && enabled && !!schoolId && !!academicYearId
  const list = useQuery({
    queryKey: ['home', 'marks-progress', schoolId, academicYearId] as const,
    queryFn: () => getExamsMarksProgress(schoolId!, academicYearId!),
    enabled: on,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
    retryDelay,
  })
  const top = list.data?.filter((e) => (e.marksLeft ?? 0) > 0).sort((a, b) => (b.marksLeft ?? 0) - (a.marksLeft ?? 0))[0]
  const summary = useQuery({
    queryKey: ['home', 'marks-summary', schoolId, top?.examId] as const,
    queryFn: () => getExamMarksSummary(schoolId!, top!.examId),
    enabled: on && !!top,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
    retryDelay,
  })
  if (!on || list.isError) return null
  if (list.isLoading) return undefined
  if (!top) return null
  if (summary.isLoading) return undefined
  if (!summary.data) return { exam: top.examName, examId: top.examId, entered: 0, total: top.marksLeft ?? 0, left: top.marksLeft ?? 0 }
  return { exam: top.examName, examId: top.examId, entered: summary.data.marksEntered, total: summary.data.marksExpected, left: summary.data.marksLeft }
}

/** The next named days from the server's upcoming read (edforge#1770); off (undefined data) without acadPhoneReads or when it fails, so Today keeps the calendar-ahead read. */
export function useUpcoming(schoolId: string | null, enabled: boolean, today: string) {
  const on = useAcadFlag('acadPhoneReads') && enabled && !!schoolId
  return useQuery({
    queryKey: ['home', 'upcoming', schoolId, today] as const,
    queryFn: () => getUpcoming(schoolId!),
    enabled: on,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
    retryDelay,
  })
}

/** Staff away and not yet signed in today, from the staff summary Today already reads; undefined when the server does not send them. */
export function useStaffToday(schoolId: string | null, enabled: boolean): { away?: number; notSignedIn?: number } | undefined {
  const lead = isSchoolLead(useAuthStore((s) => s.user), schoolId)
  const allowed = enabled && lead && !!schoolId
  const data = useQuery({
    queryKey: staffSummaryKey(schoolId!),
    queryFn: () => getStaffSummary(schoolId!),
    enabled: false,
    select: (s) => ({ away: s.awayToday, notSignedIn: s.notSignedInToday }),
  }).data
  return allowed ? data : undefined
}
