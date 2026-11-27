/**
 * The school-wide reads every People page shares: the whole staff roster,
 * the school's leave, its classrooms, its configuration and staff attendance.
 * One query key each, so the overview, the staff list and the leave board
 * read the same data and their figures agree.
 */
import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { LeaveRequestResponseDto, PeopleAuditEventDto, StaffListResponseDto, StaffResponseDto } from '@aibrains/shared-types'
import { useSchoolToday } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { apiGet, apiPut } from '../lib/api'
import { addDays, buildRoster, defaultSchoolDays, rosterCounts } from '../lib/people'
import type { SchoolConfigLite, SchoolLeaveResponse, SectionLite, StaffAttendanceDay, StaffAttendanceEntry, StaffAttendanceRange } from '../lib/people'
import { staffKeys } from './useStaff'
import { useCurrentAcademicYear } from './useAcademicYear'

const ROSTER_PAGE = 100
const ROSTER_MAX_PAGES = 20

export const peopleKeys = {
  roster: (schoolId: string) => [...staffKeys.all, 'roster', schoolId] as const,
  leave: (schoolId: string, from: string, to: string) => [...staffKeys.all, 'school-leave', schoolId, from, to] as const,
  leaveAll: (schoolId: string) => [...staffKeys.all, 'school-leave', schoolId] as const,
  sections: (schoolId: string, yearId: string) => ['people', 'sections', schoolId, yearId] as const,
  config: (schoolId: string) => ['people', 'school-config', schoolId] as const,
  attendance: (schoolId: string, from: string, to: string) => ['people', 'staff-attendance', schoolId, from, to] as const,
  attendanceAll: (schoolId: string) => ['people', 'staff-attendance', schoolId] as const,
  audit: (schoolId: string) => ['people', 'audit', schoolId] as const,
}

/** Every staff member of the school, ended employment included (archived rows are dropped by the roster). */
export function useSchoolRoster(schoolId: string | null | undefined) {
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
  return useQuery<SchoolLeaveResponse>({
    queryKey: peopleKeys.leave(schoolId ?? '', from, to),
    enabled: enabled && !!schoolId && !!from && !!to,
    staleTime: 30_000,
    queryFn: () => apiGet<SchoolLeaveResponse>(`/schools/${schoolId}/leave`, { from, to }),
  })
}

/** This year's active classrooms of the school, every page. */
export function useSchoolSections(schoolId: string | null | undefined, academicYearId: string | undefined) {
  return useQuery<SectionLite[]>({
    queryKey: peopleKeys.sections(schoolId ?? '', academicYearId ?? ''),
    enabled: !!schoolId && !!academicYearId,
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
    staleTime: 5 * 60_000,
    queryFn: () => apiGet<SchoolConfigLite>(`/schools/${schoolId}/configuration`),
  })
}

/** The days the school is open (0 = Sunday), from its configuration or the archetype's default. */
export function useSchoolDays(schoolId: string | null | undefined): number[] {
  const config = useSchoolConfig(schoolId).data
  const archetype = useTenantContext().archetype ?? null
  return config?.schoolDays?.length ? config.schoolDays : defaultSchoolDays(archetype)
}

export function useStaffAttendance(schoolId: string | null | undefined, from: string, to: string, enabled = true) {
  return useQuery<StaffAttendanceRange>({
    queryKey: peopleKeys.attendance(schoolId ?? '', from, to),
    enabled: enabled && !!schoolId,
    staleTime: 15_000,
    queryFn: () => apiGet<StaffAttendanceRange>(`/schools/${schoolId}/staff-attendance`, { from, to }),
  })
}

export function useMarkStaffAttendance(schoolId: string) {
  const qc = useQueryClient()
  return useMutation<StaffAttendanceDay, Error, { date: string; entries: StaffAttendanceEntry[] }>({
    mutationFn: ({ date, entries }) => apiPut<StaffAttendanceDay>(`/schools/${schoolId}/staff-attendance/${date}`, { entries }),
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

/** The window the roster reads leave in: a month back (who is away now) to two months ahead (coming up). */
export function rosterLeaveWindow(today: string): { from: string; to: string } {
  return { from: addDays(today, -31), to: addDays(today, 62) }
}

/**
 * The roster rows and their counts for the active school. `ready` waits for
 * the staff and the leave; classrooms fill in when Academics answers.
 */
export function usePeopleRoster(schoolId: string | null | undefined) {
  const today = useSchoolToday()
  const year = useCurrentAcademicYear(schoolId ?? undefined).data
  const roster = useSchoolRoster(schoolId)
  const window = rosterLeaveWindow(today)
  const leave = useSchoolLeave(schoolId, window.from, window.to)
  const sections = useSchoolSections(schoolId, year?.yearId)
  const rows = useMemo(
    () =>
      buildRoster({
        staff: roster.data?.items ?? [],
        schoolId: schoolId ?? '',
        leaves: leave.data?.items ?? [],
        sections: sections.data ?? [],
        today,
        yearStart: year?.startDate?.slice(0, 10),
      }),
    [roster.data, leave.data, sections.data, schoolId, today, year?.startDate],
  )
  const counts = useMemo(() => rosterCounts(rows), [rows])
  return {
    rows,
    counts,
    today,
    leaves: leave.data?.items ?? ([] as LeaveRequestResponseDto[]),
    ready: roster.isSuccess && (leave.isSuccess || leave.isError),
    /** The school-wide leave read failed (an older server, or no permission): leave shows as unknown. */
    leaveMissing: leave.isError,
    classroomsReady: sections.isSuccess,
    truncated: !!roster.data?.truncated || !!leave.data?.truncated,
    error: roster.error,
    refetch: () => {
      void roster.refetch()
      void leave.refetch()
    },
  }
}
