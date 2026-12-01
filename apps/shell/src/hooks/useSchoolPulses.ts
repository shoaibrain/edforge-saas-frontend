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
import { getDashboardSummary, paymentKeys } from '@edforge/finance-services'
import { LOW_ATTENDANCE_WINDOW_DAYS } from '@edforge/config/attendance'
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
  type TeacherSectionItem,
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
  /** The last seven school days' rates, oldest first; empty until read. */
  week: number[]
  /** Collected and billed this year; null without billing access or until read. */
  money: { collected: number; billed: number } | null
  /** The school's top moment; null until today's attendance is known. */
  moment: Moment | null
  /** Every read this row waits on has answered (a school without a current year has nothing to wait on). */
  settled: boolean
}

const base = { staleTime: 2 * 60 * 1000, refetchOnWindowFocus: false, retry: retryTransient(2) } as const

export function useSchoolPulses(schoolIds: readonly string[], seen: ReadonlySet<string>, withMoney: boolean): Record<string, SchoolPulse> {
  const timeZone = useSettings().timezone
  const today = schoolToday(timeZone)
  const trendFrom = addIsoDays(today, -LOW_ATTENDANCE_WINDOW_DAYS)

  const years = useQueries({
    queries: schoolIds.map((id) => ({
      queryKey: currentAcademicYearKey(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => schoolsHubGate(() => getCurrentAcademicYear(id), signal),
      enabled: seen.has(id),
      ...base,
      staleTime: 5 * 60 * 1000,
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
  }) as Array<{ data?: TeacherSectionItem[]; isError: boolean }>

  const trends = useQueries({
    queries: schoolIds.map((id) => ({
      queryKey: homeKeys.trend(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => schoolsHubGate(() => getAttendanceTrend(id, trendFrom, today), signal),
      enabled: seen.has(id),
      ...base,
      staleTime: 10 * 60 * 1000,
    })),
  }) as Array<{ data?: DailyAttendanceSummary[] }>

  const money = useQueries({
    queries: schoolIds.map((id) => ({
      queryKey: paymentKeys.dashboard(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => schoolsHubGate(() => getDashboardSummary(id), signal),
      enabled: seen.has(id) && withMoney,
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
    const summary = money[i]?.data
    const noYear = (years[i]?.isSuccess && !years[i]?.data) || years[i]?.isError
    pulses[id] = {
      today: attendance,
      recorded: attendance.status === 'ready' ? overview?.data?.todaySummary?.totalRecorded ?? null : null,
      week: (trends[i]?.data ?? []).slice(-WEEK).map((d) => d.attendanceRate),
      money: withMoney && summary ? { collected: summary.totalCollected ?? 0, billed: summary.totalInvoiced ?? 0 } : null,
      moment: attendance.status === 'loading' ? null : topMoment({ attendance }),
      settled: !!noYear || attendance.status !== 'loading',
    }
  })
  return pulses
}
