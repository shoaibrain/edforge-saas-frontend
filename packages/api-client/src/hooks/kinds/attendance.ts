/**
 * Attendance: one record for each student, class and day. A whole class is
 * saved through the save queue (`../../save-queue`), which keeps it while
 * there is no connection; what is here reads, corrects and clears.
 */
import type {
  AttendanceFollowUpsResponse,
  AttendanceListItemDto,
  AttendanceListResponseDto,
  AttendanceBacklogResponseDto,
  AttendanceOverviewResponseDto,
  SectionAttendanceListResponseDto,
  SectionAttendanceRangeResponseDto,
  SectionAttendanceResponseDto,
  UpdateSectionAttendanceDto,
} from '@aibrains/shared-types'
import { apiDelete, apiGet, apiPatch, type RoleContext } from '../../index'
import { SCHOOL_READ_STALE_MS, schoolConfigurationKey } from '../../school-reads'
import { countKeys } from '../useCounts'
import { asStaff, given, metaFor, seg, useKindRead, useKindWrite, withSchool, type Access, type Id, type KindRead } from './read'
import { timetableKeys } from './timetable'

const SECTION = '/academics/section-attendance'
const DAY = '/academics/attendance'

export const attendanceKindKeys = {
  section: (schoolId: Id, sectionId: Id, date: string) => ['section-attendance', 'day', schoolId, sectionId, date] as const,
  range: (schoolId: Id, sectionId: Id, from: string, to: string) => ['section-attendance', 'range-read', schoolId, sectionId, from, to] as const,
  student: (schoolId: Id, sectionId: Id, studentId: Id, from: string, to: string, role?: RoleContext) => ['section-attendance', 'student-read', schoolId, sectionId, studentId, from, to, role ?? null] as const,
  school: countKeys.attendanceOverview,
  due: (schoolId: Id, mine: boolean) => ['attendance', 'backlog', schoolId, mine] as const,
  followUps: (schoolId: Id, days?: number) => ['attendance', 'follow-ups', schoolId, days ?? null] as const,
  out: (schoolId: Id, date: string) => ['attendance', 'out', schoolId, date] as const,
  outAndLate: (schoolId: Id, date: string) => ['attendance', 'out-and-late', schoolId, date] as const,
}

/** Every read a saved or cleared mark changes. A save made outside these hooks reads them again too. */
export const attendanceReads = [['section-attendance'], ['attendance'], ['students'], ['sections', 'summary-read'], timetableKeys.all, ['home', 'attendance-overview']]

/** A class's attendance on one day. No row for a student means nobody marked them. */
export function useSectionDay(schoolId: Id, sectionId: Id, date: string, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: attendanceKindKeys.section(schoolId, sectionId, date),
    fetch: () => apiGet<SectionAttendanceListResponseDto>(SECTION, { schoolId, sectionId, date }, asStaff),
    ready: !!schoolId && !!sectionId && !!date, canRead, staleTime: 0,
  })
}

export function useSectionDays(schoolId: Id, sectionId: Id, { from, to }: { from: string; to: string }, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: attendanceKindKeys.range(schoolId, sectionId, from, to),
    fetch: () => apiGet<SectionAttendanceRangeResponseDto>(SECTION, { schoolId, sectionId, from, to }, asStaff),
    ready: !!schoolId && !!sectionId, canRead,
  })
}

/** One student's days in one class. A row for anyone else, or for another class, is never handed to the page. */
export function useStudentDays(schoolId: Id, sectionId: Id, studentId: Id, { from, to }: { from: string; to: string }, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: attendanceKindKeys.student(schoolId, sectionId, studentId, from, to, role),
    fetch: async () => {
      const days = await apiGet<SectionAttendanceResponseDto[]>(`${SECTION}/student/${seg(studentId ?? '')}`, { schoolId, sectionId, startDate: from, endDate: to }, metaFor(role))
      return days.filter((day) => day.studentId === studentId && day.sectionId === sectionId)
    },
    ready: !!schoolId && !!sectionId && !!studentId, canRead,
  })
}

/**
 * Who is out on one day across the school, with the guardian to call: every page
 * of its absent and excused records, and when they were read.
 */
export function useSchoolAbsences(schoolId: Id, date: string, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: attendanceKindKeys.out(schoolId, date),
    fetch: async () => {
      const items: AttendanceListItemDto[] = []
      let cursor: string | undefined
      do {
        const page = await apiGet<AttendanceListResponseDto>(DAY, { schoolId, date, status: 'absent,excused', include: 'guardianContact', limit: 200, ...(cursor && { cursor }) }, asStaff)
        items.push(...page.items)
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
      } while (cursor)
      return { items, readAt: Date.now() }
    },
    ready: !!schoolId && !!date, canRead, staleTime: 0,
  })
}

/**
 * Who is out or came late on one day across the school. No guardian contact is
 * asked for, so no family's phone number leaves the server.
 */
export function useSchoolOutAndLate(schoolId: Id, date: string, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: attendanceKindKeys.outAndLate(schoolId, date),
    fetch: async () => {
      const items: AttendanceListItemDto[] = []
      let cursor: string | undefined
      do {
        const page = await apiGet<AttendanceListResponseDto>(DAY, { schoolId, date, status: 'absent,excused,late,tardy', limit: 200, ...(cursor && { cursor }) }, asStaff)
        items.push(...page.items)
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
      } while (cursor)
      return items
    },
    ready: !!schoolId && !!date, canRead,
  })
}

/** The school's day: who is in, and which classes have not taken attendance. */
export function useSchoolDay(schoolId: Id, academicYearId: Id, date: string, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: attendanceKindKeys.school(schoolId, academicYearId, date),
    fetch: () => apiGet<AttendanceOverviewResponseDto>(`${DAY}/overview`, { schoolId, academicYearId, date }, asStaff),
    ready: !!schoolId && !!academicYearId && !!date, canRead,
  })
}

/**
 * Students absent in the last `days` school days (1 to 10, or the server's 5)
 * with no note. The server answers a counselor and the principal only.
 */
export function useAttendanceFollowUps(schoolId: Id, { days, canRead }: Access & { days?: number } = {}) {
  return useKindRead({
    queryKey: attendanceKindKeys.followUps(schoolId, days),
    fetch: () => apiGet<AttendanceFollowUpsResponse>('/academics/attendance/follow-ups', given({ schoolId, days }), asStaff),
    ready: !!schoolId, canRead, awaitsRelease: true,
  })
}

/** False when the school does not take student attendance in EdForge. */
export function useTakesAttendance(schoolId: Id, { canRead }: Access = {}): KindRead<boolean> {
  const read = useKindRead({
    queryKey: schoolConfigurationKey(schoolId),
    fetch: () => apiGet<{ features?: { attendance?: boolean } }>(`/schools/${seg(schoolId ?? '')}/configuration`),
    ready: !!schoolId, canRead, staleTime: SCHOOL_READ_STALE_MS,
  })
  return { ...read, data: read.data && read.data.features?.attendance !== false }
}

/** Days whose attendance was never finished, for the school or the signed-in teacher's own classes. */
export function useAttendanceDue(schoolId: Id, { mine = false, canRead }: Access & { mine?: boolean } = {}) {
  return useKindRead({
    queryKey: attendanceKindKeys.due(schoolId, mine),
    fetch: () => apiGet<AttendanceBacklogResponseDto>(`${DAY}/summary`, given({ schoolId, view: 'backlog', teacher: mine ? 'me' : undefined }), asStaff),
    ready: !!schoolId, canRead,
  })
}

interface AttendanceRef {
  date: string
  sectionId: string
  studentId: string
}
const recordPath = (schoolId: Id, { date, sectionId, studentId }: AttendanceRef) => withSchool(`${SECTION}/${seg(date)}/${seg(sectionId)}/${seg(studentId)}`, schoolId ?? '')

/** Corrects one student's record, such as a reason that came in later. */
export function useCorrectAttendance(schoolId: Id) {
  return useKindWrite(({ date, sectionId, studentId, ...body }: UpdateSectionAttendanceDto & AttendanceRef) => apiPatch<SectionAttendanceResponseDto>(recordPath(schoolId, { date, sectionId, studentId }), body, asStaff), attendanceReads)
}

/** Takes a record back, so the student is not marked. */
export function useClearAttendance(schoolId: Id) {
  return useKindWrite(({ expectedVersion, mutationId, ...ref }: AttendanceRef & { expectedVersion?: number; mutationId?: string }) => apiDelete<void>(recordPath(schoolId, ref), { params: given({ expectedVersion, mutationId }), ...asStaff }), attendanceReads)
}
