/**
 * Attendance: one record for each student, class and day. A whole class is
 * saved through the save queue (`../../save-queue`), which keeps it while
 * there is no connection; what is here reads, corrects and clears.
 */
import type {
  AttendanceBacklogResponseDto,
  AttendanceOverviewResponseDto,
  SectionAttendanceListResponseDto,
  SectionAttendanceRangeResponseDto,
  SectionAttendanceResponseDto,
  UpdateSectionAttendanceDto,
} from '@aibrains/shared-types'
import { apiDelete, apiGet, apiPatch, type RoleContext } from '../../index'
import { countKeys } from '../useCounts'
import { asStaff, given, metaFor, seg, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'
import { timetableKeys } from './timetable'

const SECTION = '/academics/section-attendance'
const DAY = '/academics/attendance'

export const attendanceKindKeys = {
  section: (schoolId: Id, sectionId: Id, date: string) => ['section-attendance', 'day', schoolId, sectionId, date] as const,
  range: (schoolId: Id, sectionId: Id, from: string, to: string) => ['section-attendance', 'range-read', schoolId, sectionId, from, to] as const,
  student: (schoolId: Id, sectionId: Id, studentId: Id, from: string, to: string, role?: RoleContext) => ['section-attendance', 'student-read', schoolId, sectionId, studentId, from, to, role ?? null] as const,
  school: countKeys.attendanceOverview,
  due: (schoolId: Id, mine: boolean) => ['attendance', 'backlog', schoolId, mine] as const,
}

const touched = [['section-attendance'], ['attendance'], ['students'], ['sections', 'summary-read'], timetableKeys.all, ['home', 'attendance-overview']]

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

/** The school's day: who is in, and which classes have not taken attendance. */
export function useSchoolDay(schoolId: Id, academicYearId: Id, date: string, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: attendanceKindKeys.school(schoolId, academicYearId, date),
    fetch: () => apiGet<AttendanceOverviewResponseDto>(`${DAY}/overview`, { schoolId, academicYearId, date }, asStaff),
    ready: !!schoolId && !!academicYearId && !!date, canRead,
  })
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
  return useKindWrite(({ date, sectionId, studentId, ...body }: UpdateSectionAttendanceDto & AttendanceRef) => apiPatch<SectionAttendanceResponseDto>(recordPath(schoolId, { date, sectionId, studentId }), body, asStaff), touched)
}

/** Takes a record back, so the student is not marked. */
export function useClearAttendance(schoolId: Id) {
  return useKindWrite(({ expectedVersion, mutationId, ...ref }: AttendanceRef & { expectedVersion?: number; mutationId?: string }) => apiDelete<void>(recordPath(schoolId, ref), { params: given({ expectedVersion, mutationId }), ...asStaff }), touched)
}
