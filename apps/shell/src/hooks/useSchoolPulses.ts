/**
 * Each school's figures for the Schools hub (#717 plan A2 T2, spec §11.7).
 *
 * The hub reads every listed school's existing Home reads (the current year,
 * today's attendance overview and classrooms, the 30-day trend and, with
 * billing access, the finance summary) under the same query keys as Home, so
 * the active school's figures come from the cache. Reads start only for a
 * school whose row has come near the screen (`seen`), and all of them pass one
 * gate of four, so ten schools never send more than four requests at once.
 */
import { useQueries } from '@tanstack/react-query'
import { retryTransient } from '@edforge/api-client/errors'
import { createRequestGate } from '@edforge/api-client/request-gate'
import { SCHOOL_READ_STALE_MS } from '@edforge/api-client/school-reads'
import { getDashboardSummary, owedSummary, paymentKeys } from '@edforge/finance-services'
import { ATTENDANCE_TREND_DAYS } from '@edforge/config/attendance'
import { addIsoDays, schoolToday } from '@edforge/date-utils'
import type { DashboardSummary } from '@edforge/types'
import { useSettings } from '../lib/shell-context'
import { topMoment, type Moment } from '../lib/today-moments'
import {
  currentAcademicYearKey,
  getAttendanceOverview,
  getAttendanceTrend,
  getCurrentAcademicYear,
  getYearClassrooms,
  type AcademicYearResponse,
  type AttendanceOverviewResponse,
  type DailyAttendanceSummary,
  type YearClassroom,
} from '../services/home.service'
import { classroomsDueToday, homeKeys, readTodayAttendance, type TodayAttendance } from './useHomeData'

/** The hub's one gate: at most four of its reads in flight. */
export const schoolsHubGate = createRequestGate(4)

/** Above this many schools the hub needs an organization summary endpoint (TD-06). */
export const HUB_FIGURES_MAX = 10

const WEEK = 7

export interface SchoolPulse {
  today: TodayAttendance
  /** Students marked today, the weight of this school's rate in the hub's sentence. */
  recorded: number | null
  /**
   * Students marked today of those enrolled, from the attendance overview's
   * day summary: the figures Today shows ("113 of 272 marked", S12-03, L-22).
   * Null until today's attendance is ready, or when the server counts nobody.
   */
  students: { marked: number; enrolled: number } | null
  /** Students enrolled across the year's open classrooms; null until read, or when the read failed. */
  studentsInYear: number | null
  /** The last seven school days' rates, oldest first; today's only once every classroom is taken. Empty until read. */
  week: number[]
  /** Paid so far this year by value, and what is late (`owedSummary`); null without billing access, until read, or when the summary's parts do not add up. */
  money: { collected: number; billed: number; rate: number | null; late: number } | null
  /** The school's top moment; null until today's attendance is known. */
  moment: Moment | null
  /** Every read this row waits on has answered (a school without a current year has nothing to wait on). */
  settled: boolean
}

const base = { staleTime: 2 * 60 * 1000, refetchOnWindowFocus: false, retry: retryTransient(2) } as const

/** An unmarked or unreadable day is a gap in the line, not a 0% day (edforge#1769); older servers send no dayState, so a day with nothing recorded counts as unmarked. */
function hasMarks(d: DailyAttendanceSummary): boolean {
  if (d.dayState) return d.dayState === 'recorded'
  return (d.totalRecorded ?? 1) > 0
}

export function useSchoolPulses(schoolIds: readonly string[], seen: ReadonlySet<string>, withMoney: boolean): Record<string, SchoolPulse> {
  const timeZone = useSettings().timezone
  const today = schoolToday(timeZone)
  const trendFrom = addIsoDays(today, -ATTENDANCE_TREND_DAYS)

  const years = useQueries({
    queries: schoolIds.map((id) => ({
      queryKey: currentAcademicYearKey(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => schoolsHubGate(() => getCurrentAcademicYear(id), signal),
      enabled: seen.has(id),
      ...base,
      staleTime: SCHOOL_READ_STALE_MS,
    })),
  }) as Array<{ data?: AcademicYearResponse | null; isSuccess: boolean; isError: boolean }>
  const yearOf = (i: number) => years[i]?.data?.yearId

  const overviews = useQueries({
    queries: schoolIds.map((id, i) => ({
      queryKey: homeKeys.attendanceOverview(id, yearOf(i)!, today),
      queryFn: ({ signal }: { signal: AbortSignal }) => schoolsHubGate(() => getAttendanceOverview(id, yearOf(i)!, today), signal),
      enabled: seen.has(id) && !!yearOf(i),
      ...base,
    })),
  }) as Array<{ data?: AttendanceOverviewResponse; error: unknown; isError: boolean }>

  const classrooms = useQueries({
    queries: schoolIds.map((id, i) => ({
      queryKey: homeKeys.classrooms(id, yearOf(i)!),
      queryFn: ({ signal }: { signal: AbortSignal }) => schoolsHubGate(() => getYearClassrooms(id, yearOf(i)!), signal),
      enabled: seen.has(id) && !!yearOf(i),
      ...base,
      staleTime: 5 * 60 * 1000,
    })),
  }) as Array<{ data?: YearClassroom[]; isError: boolean }>

  const trends = useQueries({
    queries: schoolIds.map((id) => ({
      queryKey: homeKeys.trend(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => schoolsHubGate(() => getAttendanceTrend(id, trendFrom, today), signal),
      enabled: seen.has(id),
      ...base,
      staleTime: 10 * 60 * 1000,
    })),
  }) as Array<{ data?: DailyAttendanceSummary[] }>

  // The school year's summary, the read Finance and Today make (one cache entry), not every year's invoices.
  const money = useQueries({
    queries: schoolIds.map((id, i) => ({
      queryKey: paymentKeys.dashboard(id, { academicYear: years[i]?.data?.name }),
      queryFn: ({ signal }: { signal: AbortSignal }) => schoolsHubGate(() => getDashboardSummary(id, { academicYear: years[i]?.data?.name }), signal),
      enabled: seen.has(id) && withMoney && !!years[i]?.data?.name,
      ...base,
      staleTime: 60 * 1000,
    })),
  }) as Array<{ data?: DashboardSummary }>

  const pulses: Record<string, SchoolPulse> = {}
  schoolIds.forEach((id, i) => {
    const overview = overviews[i]
    const rooms = classrooms[i]
    const sections = classroomsDueToday(overview?.data, rooms?.data, rooms?.isError ?? false)
    const attendance = readTodayAttendance(overview?.data, overview?.error, overview?.isError ?? false, sections)
    const owed = money[i]?.data ? owedSummary(money[i]!.data!) : null
    const noYear = (years[i]?.isSuccess && !years[i]?.data) || years[i]?.isError
    const summary = attendance.status === 'ready' ? overview?.data?.todaySummary : undefined
    // A half-marked morning is not the day's figure: today's point joins the line once every classroom is taken.
    const dayComplete = attendance.status === 'ready' && attendance.total > 0 && attendance.taken >= attendance.total
    pulses[id] = {
      today: attendance,
      recorded: summary?.totalRecorded ?? null,
      students: summary && summary.totalStudents > 0 ? { marked: summary.totalRecorded ?? 0, enrolled: summary.totalStudents } : null,
      studentsInYear: rooms?.data ? rooms.data.reduce((sum, c) => sum + (c.currentEnrollment ?? 0), 0) : null,
      week: (trends[i]?.data ?? [])
        .filter((d) => d.date !== today || dayComplete)
        .filter(hasMarks)
        .map((d) => d.attendanceRate)
        .filter((r): r is number => r != null)
        .slice(-WEEK),
      money: withMoney && owed?.ok ? { ...owed.paidSoFar, late: owed.late.amount } : null,
      moment: attendance.status === 'loading' ? null : topMoment({ attendance }),
      settled: !!noYear || attendance.status !== 'loading',
    }
  })
  return pulses
}
