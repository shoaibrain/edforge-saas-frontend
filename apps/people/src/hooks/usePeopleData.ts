/**
 * The school-wide reads every People page shares: the whole staff roster,
 * the school's leave, its classrooms, its configuration and staff attendance.
 * One query key each, so the overview, the staff list and the leave board
 * read the same data and their figures agree.
 */
import { useCallback, useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CalendarDateResponseDto, LeaveRequestResponseDto, MarkStaffAttendanceDto, PeopleAuditEventDto, SchoolLeaveListResponse, SchoolResponseDto, StaffAttendanceDayDto, StaffAttendanceRangeResponseDto, StaffListResponseDto, StaffResponseDto } from '@aibrains/shared-types'
import { useSchoolToday } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { SCHOOL_READ_STALE_MS, schoolConfigurationKey, schoolProfileKey } from '@edforge/api-client/school-reads'
import { apiGet, apiPut } from '../lib/api'
import { addDays, buildRoster, defaultSchoolDays, isSchoolClosed, normalizeSchoolDays, rosterCounts } from '../lib/people'
import type { AccountInfo, GatePunch, SchoolConfigLite, SectionLite } from '../lib/people'
import { useIsSchoolLead, useIsTenantAdmin, usePermission } from '@edforge/abac'
import { staffCantSignInFromSummary } from '@edforge/types'
import { staffKeys } from './useStaff'
import { useCurrentAcademicYear } from './useAcademicYear'
import { staffService } from '../services/staff.service'
import { useActiveSchoolId } from '../stores/app.store'

const ROSTER_PAGE = 100
const ROSTER_MAX_PAGES = 20

const peopleKeys = {
  roster: (schoolId: string) => [...staffKeys.all, 'roster', schoolId] as const,
  leave: (schoolId: string, from: string, to: string) => [...staffKeys.all, 'school-leave', schoolId, from, to] as const,
  leaveAll: (schoolId: string) => [...staffKeys.all, 'school-leave', schoolId] as const,
  sections: (schoolId: string, yearId: string) => ['people', 'sections', schoolId, yearId] as const,
  /** The shell's own entry for the school's configuration (S4-01). */
  config: (schoolId: string) => schoolConfigurationKey(schoolId),
  attendance: (schoolId: string, from: string, to: string) => ['people', 'staff-attendance', schoolId, from, to] as const,
  attendanceAll: (schoolId: string) => ['people', 'staff-attendance', schoolId] as const,
  audit: (schoolId: string) => ['people', 'audit', schoolId] as const,
  accounts: (schoolId: string) => ['people', 'accounts', schoolId] as const,
}

/** Every staff member of the school, ended employment included (archived rows are dropped by the roster). */
function useSchoolRoster(schoolId: string | null | undefined) {
  return useQuery<{ items: StaffResponseDto[]; truncated: boolean }>({
    queryKey: peopleKeys.roster(schoolId ?? ''),
    enabled: !!schoolId,
    staleTime: 30_000,
    queryFn: async () => {
      const items: StaffResponseDto[] = []
      let cursor: string | undefined
      let pages = 0
      do {
        const page = await apiGet<StaffListResponseDto>('/staff', { schoolId, limit: ROSTER_PAGE, ...(cursor && { cursor }) })
        items.push(...(page.items ?? []))
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
        pages += 1
      } while (cursor && pages < ROSTER_MAX_PAGES)
      return { items, truncated: !!cursor }
    },
  })
}

/** The school's leave overlapping `from`..`to` (GET /schools/:schoolId/leave). */
export function useSchoolLeave(schoolId: string | null | undefined, from: string, to: string, enabled = true) {
  return useQuery<SchoolLeaveListResponse>({
    queryKey: peopleKeys.leave(schoolId ?? '', from, to),
    enabled: enabled && !!schoolId && !!from && !!to,
    staleTime: 30_000,
    queryFn: () => apiGet<SchoolLeaveListResponse>(`/schools/${schoolId}/leave`, { from, to }),
  })
}

/** This year's active classrooms of the school, every page. */
function useSchoolSections(schoolId: string | null | undefined, academicYearId: string | undefined, enabled = true) {
  return useQuery<SectionLite[]>({
    queryKey: peopleKeys.sections(schoolId ?? '', academicYearId ?? ''),
    enabled: enabled && !!schoolId && !!academicYearId,
    staleTime: 60_000,
    queryFn: async () => {
      const items: SectionLite[] = []
      let cursor: string | undefined
      let pages = 0
      do {
        const page = await apiGet<{ items?: SectionLite[]; lastEvaluatedKey?: string; hasMore?: boolean }>('/academics/sections', {
          schoolId,
          academicYearId,
          isActive: true,
          limit: 200,
          ...(cursor && { cursor }),
        })
        items.push(...(page.items ?? []))
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
        pages += 1
      } while (cursor && pages < 10)
      return items
    },
  })
}

export function useSchoolConfig(schoolId: string | null | undefined) {
  return useQuery<SchoolConfigLite>({
    queryKey: peopleKeys.config(schoolId ?? ''),
    enabled: !!schoolId,
    staleTime: SCHOOL_READ_STALE_MS,
    queryFn: () => apiGet<SchoolConfigLite>(`/schools/${schoolId}/configuration`),
  })
}

/** The principal's name as the school's record has it: who a staff member's request goes to. */
export function usePrincipalName(schoolId: string | null | undefined): string | undefined {
  return useQuery({
    queryKey: schoolProfileKey(schoolId ?? ''),
    enabled: !!schoolId,
    staleTime: SCHOOL_READ_STALE_MS,
    queryFn: () => apiGet<SchoolResponseDto>(`/schools/${schoolId}`),
    select: (school) => school.principalName?.trim() || undefined,
  }).data
}

/** The days the school is open (0 = Sunday), from its configuration or the archetype's default. */
export function useSchoolDays(schoolId: string | null | undefined): number[] {
  const config = useSchoolConfig(schoolId).data
  const archetype = useTenantContext().archetype ?? null
  const days = normalizeSchoolDays(config?.schoolDays)
  return days.length ? days : defaultSchoolDays(archetype)
}

/**
 * Whether the school is shut on `day`: its weekly day off, or a holiday or closure on its calendar.
 * `readCalendar: false` uses the calendar only when it is already cached, so the page makes no request for it.
 */
export function useSchoolClosed(schoolId: string | null | undefined, day: string, readCalendar = true): boolean {
  const schoolDays = useSchoolDays(schoolId)
  const calendar = useQuery<{ isHoliday?: boolean; isInstructionalDay?: boolean } | null>({
    queryKey: ['calendar-dates', schoolId ?? '', 'range', day, day],
    enabled: readCalendar && !!schoolId && !!day,
    staleTime: SCHOOL_READ_STALE_MS,
    retry: false,
    queryFn: async () => {
      const page = await apiGet<{ items?: Array<{ date: string; isHoliday?: boolean; isInstructionalDay?: boolean }> }>(`/schools/${schoolId}/calendar-dates`, { startDate: day, endDate: day, limit: 100 })
      return page.items?.find((d) => d.date.slice(0, 10) === day) ?? null
    },
  })
  return isSchoolClosed(day, schoolDays, calendar.data)
}

interface CalendarDatesPage {
  items?: CalendarDateResponseDto[]
  lastEvaluatedKey?: string
  hasMore?: boolean
}

export interface SchoolClosure {
  day: string
  name?: string
  /** Staff work and students stay home, so its name is a kind of day ("Staff learning day"), not a holiday's. */
  staffDay?: boolean
}

/** The holidays and closures of a range, each with the calendar's name for it. The weekly days off are `useSchoolDays`. */
export function useSchoolClosures(schoolId: string | null | undefined, from: string, to: string, enabled = true) {
  return useQuery<SchoolClosure[]>({
    queryKey: ['calendar-dates', schoolId ?? '', 'closures', from, to],
    enabled: enabled && !!schoolId,
    staleTime: SCHOOL_READ_STALE_MS,
    queryFn: async () => {
      const out: SchoolClosure[] = []
      let cursor: string | undefined
      do {
        const page: CalendarDatesPage = await apiGet<CalendarDatesPage>(`/schools/${schoolId}/calendar-dates`, { startDate: from, endDate: to, limit: 100, ...(cursor && { cursor }) })
        for (const d of page.items ?? []) {
          if (!d.isHoliday && d.isInstructionalDay !== false) continue
          const name = d.calendarEvents?.find((e) => e.description?.trim())?.description?.trim()
          out.push({ day: d.date.slice(0, 10), ...(name && { name }), ...(d.calendarEvents?.some((e) => e.eventType === 'teacher_only') && { staffDay: true }) })
        }
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
      } while (cursor)
      return out
    },
  })
}

/** The days the school's calendar shuts between `from` and `to` (holidays, closures): one read of the range. */
export function useSchoolClosedDays(schoolId: string | null | undefined, from: string, to: string, enabled = true): ReadonlySet<string> {
  const query = useQuery<ReadonlySet<string>>({
    queryKey: ['calendar-dates', schoolId ?? '', 'range', from, to],
    enabled: enabled && !!schoolId && !!from && !!to,
    staleTime: SCHOOL_READ_STALE_MS,
    retry: false,
    queryFn: async () => {
      const page = await apiGet<{ items?: Array<{ date: string; isHoliday?: boolean; isInstructionalDay?: boolean }> }>(`/schools/${schoolId}/calendar-dates`, { startDate: from, endDate: to, limit: 100 })
      return new Set((page.items ?? []).filter((d) => d.isHoliday || d.isInstructionalDay === false).map((d) => d.date.slice(0, 10)))
    },
  })
  return query.data ?? NO_DAYS
}

const NO_DAYS: ReadonlySet<string> = new Set()

/** A school day's first tap in and last tap out, staff or students (`acadDevices`). */
export function useGatePunches(schoolId: string | null | undefined, date: string, personType: 'staff' | 'student', enabled: boolean) {
  return useQuery<{ items: GatePunch[] }>({
    queryKey: ['gate-punches', schoolId ?? '', date, personType],
    enabled: enabled && !!schoolId,
    staleTime: 30_000,
    queryFn: () => apiGet<{ items: GatePunch[] }>('/academics/devices/punches', { schoolId, date, personType }),
  })
}

export function useStaffAttendance(schoolId: string | null | undefined, from: string, to: string, enabled = true) {
  return useQuery<StaffAttendanceRangeResponseDto>({
    queryKey: peopleKeys.attendance(schoolId ?? '', from, to),
    enabled: enabled && !!schoolId,
    staleTime: 15_000,
    queryFn: () => apiGet<StaffAttendanceRangeResponseDto>(`/schools/${schoolId}/staff-attendance`, { from, to }),
  })
}

/** After a day is written: it shows at once, and every read of attendance is made again. */
export function useStaffDayWritten(schoolId: string) {
  const qc = useQueryClient()
  return useCallback(
    (day: StaffAttendanceDayDto) => {
      qc.setQueryData<StaffAttendanceRangeResponseDto>(peopleKeys.attendance(schoolId, day.date, day.date), { enabled: true, days: [day] })
      void qc.invalidateQueries({ queryKey: peopleKeys.attendanceAll(schoolId) })
    },
    [qc, schoolId],
  )
}

export function useMarkStaffAttendance(schoolId: string) {
  const qc = useQueryClient()
  return useMutation<StaffAttendanceDayDto, Error, MarkStaffAttendanceDto & { date: string }>({
    mutationFn: ({ date, entries, expectedVersion }) =>
      apiPut<StaffAttendanceDayDto>(`/schools/${schoolId}/staff-attendance/${date}`, { entries, ...(expectedVersion !== undefined && { expectedVersion }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: peopleKeys.attendanceAll(schoolId) }),
  })
}

/** The latest people changes at the school (GET /audit/people), newest first. */
export function usePeopleAudit(schoolId: string | null | undefined, enabled = true) {
  return useQuery<PeopleAuditEventDto[]>({
    queryKey: peopleKeys.audit(schoolId ?? ''),
    enabled: enabled && !!schoolId,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => (await apiGet<{ items: PeopleAuditEventDto[] }>('/audit/people', { schoolId, limit: 20 })).items ?? [],
  })
}

interface UserRow {
  userId: string
  lastInvitedAt?: string
  lastLoginAt?: string
  /** R4B-6: null when the sign-in service could not say. */
  mfaEnabled?: boolean | null
  schoolRoles?: Array<{ schoolId: string; roles?: string[]; role?: string }>
}

/** The school's user accounts (GET /users?schoolId): invites, last sign-in, 2-step and sign-in roles. Organization admins only: the server refuses anyone else. */
function useSchoolAccounts(schoolId: string | null | undefined, enabled = true) {
  return useQuery<Map<string, AccountInfo>>({
    queryKey: peopleKeys.accounts(schoolId ?? ''),
    enabled: enabled && !!schoolId,
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      const out = new Map<string, AccountInfo>()
      let cursor: string | undefined
      let pages = 0
      do {
        const page = await apiGet<{ items?: UserRow[]; lastEvaluatedKey?: string; hasMore?: boolean }>('/users', { schoolId, limit: 100, ...(cursor && { cursor }) })
        for (const u of page.items ?? []) {
          const here = (u.schoolRoles ?? []).filter((r) => r.schoolId === schoolId)
          out.set(u.userId, { lastInvitedAt: u.lastInvitedAt, lastLoginAt: u.lastLoginAt, mfaEnabled: u.mfaEnabled, roles: here.flatMap((r) => r.roles ?? (r.role ? [r.role] : [])) })
        }
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
        pages += 1
      } while (cursor && pages < 10)
      return out
    },
  })
}

/**
 * Staff on the school's list who can't sign in (no login, invited, login
 * off), from `GET /staff/summary`: the read and the query key the shell's
 * dock badge uses, so the overview's Needs you row and the Staff badge are
 * one figure, and People asks nothing while the dock's answer is fresh. The
 * server answers the school's leaders only. Undefined until read.
 */
export function useStaffCantSignIn(schoolId: string | null | undefined, enabled: boolean): number | undefined {
  return useQuery({
    queryKey: staffKeys.summary(schoolId ?? ''),
    queryFn: () => staffService.getStaffSummary(schoolId!),
    enabled: enabled && !!schoolId,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
    select: staffCantSignInFromSummary,
  }).data
}

/** The window the roster reads leave in: a month back (who is away now) to two months ahead (coming up). */
export function rosterLeaveWindow(today: string): { from: string; to: string } {
  return { from: addDays(today, -31), to: addDays(today, 62) }
}

/**
 * What a People screen shows beyond the staff list (S4-02, L-8). Each is one
 * read, so a screen names only what it renders: Add staff reads the staff
 * alone; the attendance register no leave window, classrooms or accounts. A row's
 * classroom fields (teaching, the classrooms fact, the "no classroom" flag)
 * hold only where `classrooms` is read, its leave (today's leave, waiting,
 * next leave) only where `leave` is, and `account` only where `accounts` is.
 */
export interface RosterReads {
  /** The school's leave around today (leaders only): who is away, waiting and coming up. */
  leave?: boolean
  /** This year's classrooms: teaching load, the classrooms fact and its flag. */
  classrooms?: boolean
  /** The school's user accounts (organization admins only): last invite, last sign-in, 2-step, sign-in roles. */
  accounts?: boolean
}

/**
 * The roster rows and their counts for the active school, with the reads the
 * screen names. `ready` waits for the staff and, where the screen reads it
 * for a leader, the leave; classrooms fill in when Academics answers. The
 * school-wide leave and the accounts are read by leaders only: anyone else is
 * refused them (403), so their roster never asks and never shows leave as
 * unknown.
 */
export function usePeopleRoster(schoolId: string | null | undefined, reads: RosterReads) {
  const today = useSchoolToday()
  const year = useCurrentAcademicYear(schoolId ?? undefined).data
  const isLead = useIsSchoolLead(schoolId)
  const roster = useSchoolRoster(schoolId)
  const window = rosterLeaveWindow(today)
  const readsLeave = isLead && !!reads.leave
  const leave = useSchoolLeave(schoolId, window.from, window.to, readsLeave)
  const canViewClassrooms = usePermission('view', 'scheduling', schoolId ?? undefined)
  const sections = useSchoolSections(schoolId, year?.yearId, !!reads.classrooms && canViewClassrooms)
  const isAdmin = useIsTenantAdmin()
  const accounts = useSchoolAccounts(schoolId, isAdmin && !!reads.accounts)
  const rows = useMemo(
    () =>
      buildRoster({
        staff: roster.data?.items ?? [],
        schoolId: schoolId ?? '',
        leaves: leave.data?.items ?? [],
        sections: sections.data ?? [],
        today,
        yearStart: year?.startDate?.slice(0, 10),
        accounts: accounts.data,
      }),
    [roster.data, leave.data, sections.data, schoolId, today, year?.startDate, accounts.data],
  )
  const counts = useMemo(() => rosterCounts(rows, year?.startDate?.slice(0, 10) ?? ''), [rows, year?.startDate])
  return {
    rows,
    counts,
    today,
    yearStart: year?.startDate?.slice(0, 10),
    yearName: year?.name,
    leaves: leave.data?.items ?? ([] as LeaveRequestResponseDto[]),
    ready: roster.isSuccess && (!readsLeave || leave.isSuccess || leave.isError),
    /** A leader's school-wide leave read failed (an older server): leave shows as unknown. Never true for anyone else. */
    leaveMissing: readsLeave && leave.isError,
    classroomsReady: sections.isSuccess,
    /** The year's active classrooms, taught or not; empty until read or without `scheduling`. */
    sections: sections.data ?? ([] as SectionLite[]),
    truncated: !!roster.data?.truncated || !!leave.data?.truncated,
    error: roster.error,
    /** When the page's figures were read: the older of the staff and (for a leader) the leave read, for its FreshLine. */
    asOf: rosterAsOf(roster.dataUpdatedAt, readsLeave ? leave.dataUpdatedAt : undefined),
    refetch: () => {
      void roster.refetch()
      if (readsLeave) void leave.refetch()
    },
  }
}

function rosterAsOf(staffAt: number, leaveAt: number | undefined): number | null {
  const times = [staffAt, leaveAt].filter((ms): ms is number => !!ms)
  return times.length > 0 ? Math.min(...times) : null
}

export interface LedClass {
  sectionId: string
  label: string
}

/**
 * What to name when reading a teacher's classes: the chosen school. The server
 * refuses that read with no school to everyone but the tenant admin, who reads
 * across all schools only when none is chosen. Null: don't read yet.
 */
export function useTeacherClassesScope(schoolId: string | null): { schoolId?: string } | null {
  const admin = useIsTenantAdmin()
  return schoolId ? { schoolId } : admin ? {} : null
}

/**
 * Open classes a staff member is the teacher of record on (#1736). The school
 * decides who takes them over; the status dialog only warns. Null while unread
 * or when the read fails.
 */
export function useLedOpenClasses(staffId: string, enabled: boolean) {
  const activeSchoolId = useActiveSchoolId()
  // A school role must name its school. A tenant admin reads every school's classes.
  const isTenantAdmin = useIsTenantAdmin()
  const schoolId = isTenantAdmin ? undefined : activeSchoolId
  return useQuery<LedClass[] | null>({
    queryKey: ['sections', 'teacher', staffId, 'open', schoolId],
    queryFn: async () => {
      const items: LedSection[] = []
      let cursor: string | undefined
      let pages = 0
      do {
        const page = await apiGet<{ items?: LedSection[]; lastEvaluatedKey?: string; hasMore?: boolean } | LedSection[]>('/academics/sections', {
          teacherId: staffId,
          ...(schoolId && { schoolId }),
          limit: 200,
          ...(cursor && { cursor }),
        })
        if (Array.isArray(page)) {
          items.push(...page)
          break
        }
        items.push(...(page.items ?? []))
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
        pages += 1
      } while (cursor && pages < 10)
      return items
        .filter((s) => s.isActive !== false && s.status !== 'closed' && s.primaryTeacherId === staffId)
        .map((s) => ({ sectionId: s.sectionId, label: [s.courseName, s.sectionName || s.sectionNumber].filter(Boolean).join(' ') }))
    },
    enabled: enabled && !!staffId,
    staleTime: 60_000,
    retry: false,
  })
}

interface LedSection {
  sectionId: string
  sectionNumber: string
  sectionName?: string
  courseName?: string
  primaryTeacherId?: string
  isActive?: boolean
  status?: string
}
