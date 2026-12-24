/**
 * The reads behind the counts in `counts.ts`. Each uses the query key the app
 * already has for that read, so a count beside a list costs no second request.
 *
 * `canRead` is the caller's answer to "may this person see it" (the server
 * refuses the rest): without it nothing is asked and the figure is `off`.
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type {
  ApprovalInboxResponseDto,
  AttendanceOverviewResponseDto,
  EnrollmentSummaryDto,
  ResidenceResponseDto,
  StaffSummaryDto,
  TransportRouteResponseDto,
} from '@aibrains/shared-types'
import { readApiError, readDomainCode, retryTransient } from '../errors'
import { useFeatureSwitches, type FeatureKey } from '../features'
import { apiGet } from '../index'
import {
  approvalsWaiting,
  attendanceToday,
  boarders,
  familiesEnrolled,
  homeroomClasses,
  riders,
  staffAway,
  staffIn,
  staffNotIn,
  staffOnStaff,
  studentsEnrolled,
  type ApprovalsWaiting,
  type AttendanceToday,
} from './counts'
import { figureOf, LOADING, OFF, UNAVAILABLE, type Figure } from './figure'

type Id = string | null | undefined
interface Access {
  canRead?: boolean
}

export const countKeys = {
  enrollment: (schoolId: Id, yearId: Id) => ['home', 'enrollment-fallback', schoolId, yearId] as const,
  families: (schoolId: Id, yearId: Id) => ['home', 'families', schoolId, yearId] as const,
  staffSummary: (schoolId: Id) => ['staff', 'summary', schoolId] as const,
  attendanceOverview: (schoolId: Id, yearId: Id, date: string) => ['home', 'attendance-overview', schoolId, yearId, date] as const,
  approvalsInbox: (schoolId: Id) => ['approvals-inbox', schoolId] as const,
  residences: (schoolId: Id) => ['residences', schoolId] as const,
  transportRoutes: (schoolId: Id) => ['transport-routes', schoolId] as const,
}

const quiet = { meta: { gracefulDegradation: true } } as const
const FRESH_MS = 60 * 1000
const SLOW_MS = 5 * 60 * 1000

const retry = retryTransient(2)

const isOffCode = (error: unknown): boolean => readDomainCode(error)?.endsWith('_DISABLED') === true

function read<T>(query: { data: T | undefined; error: unknown }, asked: boolean, count: (data: T) => Figure): Figure {
  if (!asked || isOffCode(query.error)) return OFF
  return figureOf(query, count)
}

// ── People ──────────────────────────────────────────────────────────────────

export function useStudentsEnrolled(schoolId: Id, academicYearId: Id, { canRead = true }: Access = {}): Figure {
  const { data, error } = useQuery({
    queryKey: countKeys.enrollment(schoolId, academicYearId),
    queryFn: () => apiGet<EnrollmentSummaryDto>(`/academics/schools/${schoolId}/years/${academicYearId}/enrollments/summary`),
    enabled: canRead && !!schoolId && !!academicYearId,
    staleTime: SLOW_MS,
    retry,
  })
  return useMemo(() => read({ data, error }, canRead, studentsEnrolled), [data, error, canRead])
}

/**
 * The server answers the leaders and the accountant only, so a 403 is off, as `canRead`
 * false is. So is a server that doesn't have the count yet and refuses `include=families`.
 */
export function useFamiliesEnrolled(schoolId: Id, academicYearId: Id, { canRead = true }: Access = {}): Figure {
  const { data, error } = useQuery({
    queryKey: countKeys.families(schoolId, academicYearId),
    queryFn: () => apiGet<{ familyCount?: number }>('/academics/dashboard/overview', { schoolId, academicYearId, include: 'families' }, quiet),
    enabled: canRead && !!schoolId && !!academicYearId,
    staleTime: SLOW_MS,
    retry,
  })
  const refused = !!error && (readApiError(error).status === 403 || readDomainCode(error) === 'DASHBOARD_INCLUDE_INVALID')
  return useMemo(() => read({ data, error }, canRead && !refused, familiesEnrolled), [data, error, canRead, refused])
}

export interface StaffToday {
  onStaff: Figure
  in: Figure
  notIn: Figure
  away: Figure
}

/** Staff counts. The server answers the school's leaders only. */
export function useStaffToday(schoolId: Id, { canRead = true }: Access = {}): StaffToday {
  const { data, error } = useQuery({
    queryKey: countKeys.staffSummary(schoolId),
    queryFn: () => apiGet<StaffSummaryDto>('/staff/summary', { schoolId }, quiet),
    enabled: canRead && !!schoolId,
    staleTime: SLOW_MS,
    refetchOnWindowFocus: false,
    retry,
  })
  return useMemo(
    () => ({
      onStaff: read({ data, error }, canRead, staffOnStaff),
      in: read({ data, error }, canRead, staffIn),
      notIn: read({ data, error }, canRead, staffNotIn),
      away: read({ data, error }, canRead, staffAway),
    }),
    [data, error, canRead],
  )
}

// ── Today's attendance ──────────────────────────────────────────────────────

export interface AttendanceCounts extends AttendanceToday {
  classes: Figure
}

/** `date` is today at the school (`useSchoolToday`), never the device's day. */
export function useAttendanceToday(schoolId: Id, academicYearId: Id, date: string, { canRead = true }: Access = {}): AttendanceCounts {
  const { data, error } = useQuery({
    queryKey: countKeys.attendanceOverview(schoolId, academicYearId, date),
    queryFn: () => apiGet<AttendanceOverviewResponseDto>('/academics/attendance/overview', { schoolId, academicYearId, date }),
    enabled: canRead && !!schoolId && !!academicYearId,
    staleTime: FRESH_MS,
    retry,
  })
  return useMemo(() => {
    const of = (pick: keyof AttendanceToday) => read({ data, error }, canRead, (overview) => attendanceToday(overview)[pick])
    return { in: of('in'), late: of('late'), absent: of('absent'), notMarked: of('notMarked'), classes: read({ data, error }, canRead, homeroomClasses) }
  }, [data, error, canRead])
}

// ── Behind a school's switches ──────────────────────────────────────────────

function useSwitched<T>(feature: FeatureKey, schoolId: Id, canRead: boolean, queryKey: readonly unknown[], fetch: () => Promise<T>, staleTime: number) {
  const { isOn, status } = useFeatureSwitches()
  const on = isOn(feature)
  const { data, error } = useQuery({ queryKey, queryFn: fetch, enabled: canRead && on && !!schoolId, staleTime, retry })
  const waiting = canRead && status === 'loading'
  return { data, error, asked: canRead && on, waiting }
}

/** Students who sleep at school. A warden gets the residences they look after. */
export function useBoarders(schoolId: Id, { canRead = true }: Access = {}): Figure {
  const { data, error, asked, waiting } = useSwitched('acadResidential', schoolId, canRead, countKeys.residences(schoolId), () => apiGet<ResidenceResponseDto[]>(`/academics/schools/${schoolId}/residences`, undefined, quiet), SLOW_MS)
  return useMemo(() => (waiting ? LOADING : read({ data, error }, asked, boarders)), [data, error, asked, waiting])
}

export function useRiders(schoolId: Id, { canRead = true }: Access = {}): Figure {
  const { data, error, asked, waiting } = useSwitched('acadTransport', schoolId, canRead, countKeys.transportRoutes(schoolId), () => apiGet<{ items: TransportRouteResponseDto[] }>('/academics/transport/routes', { schoolId }, quiet), SLOW_MS)
  return useMemo(() => (waiting ? LOADING : read({ data, error }, asked, (routes) => riders(routes.items))), [data, error, asked, waiting])
}

const NO_APPROVALS: ApprovalsWaiting = Object.freeze({ total: OFF, groups: {}, formsToClose: OFF })
const APPROVALS_LOADING: ApprovalsWaiting = Object.freeze({ total: LOADING, groups: {}, formsToClose: LOADING })
const APPROVALS_UNREAD: ApprovalsWaiting = Object.freeze({ total: UNAVAILABLE, groups: {}, formsToClose: UNAVAILABLE })

const readApprovals = (schoolId: Id) => () => apiGet<ApprovalInboxResponseDto>('/academics/approvals/inbox', { schoolId }, { meta: { roleContext: 'Staff', gracefulDegradation: true } })

/**
 * The same count from an inbox a page has already read, so a figure in the
 * frame costs no request of its own. Undefined until a page has read it, then
 * held for the session.
 */
export function useApprovalsHeld(schoolId: Id, { money, canRead = true }: Access & { money: boolean }): ApprovalsWaiting | undefined {
  const { data } = useQuery({ queryKey: countKeys.approvalsInbox(schoolId), queryFn: readApprovals(schoolId), enabled: false, gcTime: Infinity })
  return useMemo(() => (canRead && data ? approvalsWaiting(data, { money }) : undefined), [data, canRead, money])
}

/**
 * What waits for this person's decision. `money` is `seesMoneyApprovals` from
 * `@edforge/abac`: false for a vice principal, whose total then leaves it out.
 */
export function useApprovalsWaiting(schoolId: Id, { money, canRead = true }: Access & { money: boolean }): ApprovalsWaiting {
  const { data, error, asked, waiting } = useSwitched(
    'acadApprovalsInbox', schoolId, canRead, countKeys.approvalsInbox(schoolId),
    readApprovals(schoolId), FRESH_MS,
  )
  return useMemo(() => {
    if (waiting) return APPROVALS_LOADING
    if (!asked || isOffCode(error)) return NO_APPROVALS
    if (data) return approvalsWaiting(data, { money })
    return error ? APPROVALS_UNREAD : APPROVALS_LOADING
  }, [data, error, asked, waiting, money])
}
