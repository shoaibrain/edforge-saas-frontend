/**
 * Home Service
 *
 * Thin API wrapper for home page data aggregation.
 * Calls academics endpoints directly via @edforge/api-client
 * (the shell cannot import academics MFE internal modules).
 */

import { currentAcademicYearKey } from '@edforge/api-client/school-reads'
import type { AttendanceListResponseDto, AttendancePolicy, ExamListResponseDto, SectionClassworkSummaryDto, SectionTimetableResponseDto, SectionsSummaryResponseDto, StaffSummaryDto } from '@aibrains/shared-types'
import { apiGet } from '../lib/api'

// ============================================================================
// TYPES
// ============================================================================

export interface AcademicsOverviewResponse {
  enrollment: {
    totalEnrolled: number
    byGradeLevel: Record<string, number>
    byStatus: Record<string, number>
  }
  activeSectionsCount: number
}

/** How many students are below the threshold; `partial` when the server could not read every day. */
export interface LowAttendanceCount {
  total: number
  partial: boolean
}

export interface DailyAttendanceSummary {
  date: string
  totalStudents: number
  totalRecorded: number
  present: number
  absent: number
  late: number
  excused: number
  attendanceRate: number
  /** edforge#1769, absent on older servers: a day with no record is not a 0% day. */
  dayState?: 'recorded' | 'unmarked' | 'unavailable'
  expectedRate?: number | null
  markedRate?: number | null
  /** Today by grade code; `recordedCount` is absent on older servers. */
  byGradeLevel?: Record<string, { total: number; present: number; absent: number; rate?: number; recordedCount?: number }>
}

export interface AcademicYearResponse {
  yearId: string
  name: string
  startDate: string
  endDate: string
  status: string
}

export interface TeacherSectionItem {
  sectionId: string
  sectionNumber: string
  sectionName?: string | null
  courseName: string | null
  courseCode: string | null
  currentEnrollment: number
  maxEnrollment: number
  locationRoomNumber: string | null
  isActive: boolean
  /**
   * The rest of the section read that the phone's Today uses (#756 §6.1):
   * the weekly meetings, 0 = Sunday (an empty list means `classPeriodId`
   * every day), the room, and whether it keeps the school's daily register.
   */
  meetings?: Array<{ dayOfWeek: number; classPeriodId: string }>
  classPeriodId?: string
  roomNumber?: string
  keepsDailyRegister?: boolean
}

/** The classroom's display name, as the Classrooms list shows it; its course and identifier when it has none. */
export function classroomName(s: Pick<TeacherSectionItem, 'sectionName' | 'sectionNumber' | 'courseName' | 'courseCode'>): string {
  return s.sectionName || `${s.courseName || s.courseCode || ''} ${s.sectionNumber}`.trim()
}

export interface SectionRosterResponse {
  sectionId: string
  students: Array<{ studentId: string }>
  totalCount: number
}

// ============================================================================
// API CALLS
// ============================================================================

export async function getAcademicsOverview(
  schoolId: string,
  academicYearId: string,
  date: string,
): Promise<AcademicsOverviewResponse> {
  return apiGet<AcademicsOverviewResponse>('/academics/dashboard/overview', {
    schoolId,
    academicYearId,
    date,
  })
}

// ── Fallback for the enrolled count (same server count as the overview) ──

export interface EnrollmentSummaryResponse {
  totalEnrolled: number
  byGradeLevel: Record<string, number>
  byStatus: Record<string, number>
}

export async function getEnrollmentSummary(
  schoolId: string,
  academicYearId: string,
): Promise<EnrollmentSummaryResponse> {
  return apiGet<EnrollmentSummaryResponse>(
    `/academics/schools/${schoolId}/years/${academicYearId}/enrollments/summary`,
  )
}

// ── Alert & Trend endpoints ─────────────────────────────────────────────

/** The alerts list is paged; only its `totalAtRiskCount` is read, so one row is enough. */
export async function getLowAttendanceCount(
  schoolId: string,
  academicYearId: string,
  threshold: number,
  startDate: string,
  endDate: string,
): Promise<LowAttendanceCount> {
  const res = await apiGet<{ totalAtRiskCount: number; partial?: boolean }>('/academics/attendance/alerts', {
    schoolId,
    academicYearId,
    threshold,
    startDate,
    endDate,
    limit: 1,
  })
  return { total: res.totalAtRiskCount, partial: res.partial === true }
}

export async function getAttendanceTrend(
  schoolId: string,
  startDate: string,
  endDate: string,
): Promise<DailyAttendanceSummary[]> {
  return apiGet<DailyAttendanceSummary[]>('/academics/attendance/trend', {
    schoolId,
    startDate,
    endDate,
  })
}

/** One cache entry for the current year, shared by every module (S4-01; #711 PR-6). 404 → null. */
export { currentAcademicYearKey }

/** 404 → null (no year is current yet); any other failure throws. Every reader of the shared entry does the same. */
export async function getCurrentAcademicYear(
  schoolId: string,
): Promise<AcademicYearResponse | null> {
  try {
    return await apiGet<AcademicYearResponse>(
      `/schools/${schoolId}/academic-years/current`,
    )
  } catch (error: unknown) {
    const status = (error as { response?: { status?: number } })?.response?.status
    if (status === 404) return null
    throw error
  }
}

// ── Section-level attendance overview ──────────────────────────────────

export interface SectionCompletionItem {
  sectionId: string
  sectionNumber: string
  courseName: string
  studentCount: number
  recordedCount: number
  /** Students recorded as attending (any status but absent or excused). Absent on older servers. */
  presentCount?: number
  isComplete: boolean
  /** Under the register policy, whether the classroom is due to take attendance today. */
  expected?: boolean
  /** The classroom keeps the school's daily register (a grade section, not a subject class). */
  keepsDailyRegister?: boolean
}

export interface AttendanceOverviewResponse {
  todaySummary: DailyAttendanceSummary
  sectionCompletion: {
    totalSections: number
    sectionsWithAttendance: number
    sections: SectionCompletionItem[]
    /** The classroom reads failed: the counts are unknown, not zero. */
    unavailable?: true
  }
  /** From the school calendar; absent when the calendar can't be read. */
  isInstructionalDay?: boolean
  /** The policy the server counted the day under; absent on older servers. */
  effectiveMode?: AttendancePolicy
}

export async function getAttendanceOverview(
  schoolId: string,
  academicYearId: string,
  date: string,
): Promise<AttendanceOverviewResponse> {
  return apiGet<AttendanceOverviewResponse>('/academics/attendance/overview', {
    schoolId,
    academicYearId,
    date,
  })
}

/**
 * One open classroom of the year, as `GET /academics/sections/summary` gives
 * it: the fields Home reads from a classroom, and its classwork health
 * (#1628 R4B-2). `classwork` is null when the school's classwork could not be
 * read, and absent from a server that does not send it; either way unknown.
 */
export type YearClassroom = Pick<TeacherSectionItem, 'sectionId' | 'sectionNumber' | 'sectionName' | 'courseName' | 'courseCode' | 'currentEnrollment' | 'keepsDailyRegister'> & {
  classwork?: SectionClassworkSummaryDto | null
}

/**
 * Every open classroom of the year in one read: the set the Classrooms list
 * and the Active classrooms count use, with each one's classwork. The
 * attendance overview also lists old homeroom rows that have no course, so
 * Home narrows it to this set.
 */
export async function getYearClassrooms(
  schoolId: string,
  academicYearId: string,
  signal?: AbortSignal,
): Promise<YearClassroom[]> {
  const res = await apiGet<SectionsSummaryResponseDto>(
    '/academics/sections/summary',
    { schoolId, academicYearId, include: 'classwork' },
    signal ? { signal } : undefined,
  )
  return (res.items ?? []).map((s) => ({
    sectionId: s.sectionId,
    sectionNumber: s.sectionNumber ?? '',
    sectionName: s.sectionName ?? null,
    courseName: s.courseName ?? null,
    courseCode: s.courseCode ?? null,
    currentEnrollment: s.studentCount,
    ...(s.classwork !== undefined && { classwork: s.classwork }),
  }))
}

/**
 * Classrooms with no classwork this term, among `ids` when given. Null when
 * no classroom's classwork is known (an older server, a failed read, or no
 * term), so the count is never a made-up zero.
 */
export function classroomsWithoutClasswork(rooms: readonly YearClassroom[] | undefined, ids?: ReadonlySet<string>): number | null {
  if (!rooms) return null
  const known = rooms.filter((r) => (!ids || ids.has(r.sectionId)) && typeof r.classwork?.hasAnyThisTerm === 'boolean')
  if (known.length === 0) return null
  return known.filter((r) => r.classwork!.hasAnyThisTerm === false).length
}

/**
 * #1628 R4B-3: today's absent and late records with the guardian to call,
 * first page only (Today names the first hundred and says when there are more).
 * GET /academics/attendance?schoolId=&date=&status=absent,late&include=guardianContact
 */
export async function getFollowUps(schoolId: string, date: string, signal?: AbortSignal): Promise<AttendanceListResponseDto> {
  return apiGet<AttendanceListResponseDto>(
    '/academics/attendance',
    { schoolId, date, status: 'absent,late', include: 'guardianContact', limit: FOLLOW_UPS_PAGE },
    signal ? { signal } : undefined,
  )
}

export const FOLLOW_UPS_PAGE = 100

export async function getTeacherSections(
  schoolId: string,
  academicYearId?: string,
): Promise<{ items: TeacherSectionItem[] }> {
  const params: Record<string, unknown> = {
    schoolId,
    isActive: true,
    limit: 50,
  }
  if (academicYearId) params.academicYearId = academicYearId
  return apiGet<{ items: TeacherSectionItem[] }>('/academics/sections', params)
}

/** The staff record linked to the signed-in user (GET /users/:id, self access), or null when there is none. */
/**
 * The signed-in teacher's day at the school (#1628 R4B-11): today's periods in
 * order, with the date's bell times, cover from approved leave and whether
 * attendance was taken. One read; the server resolves "me" to the caller's
 * staff record. A student or parent gets 403 `TIMETABLE_STAFF_ONLY`.
 */
export async function getMyTimetable(schoolId: string): Promise<SectionTimetableResponseDto> {
  return apiGet<SectionTimetableResponseDto>('/academics/sections', { schoolId, view: 'timetable', teacher: 'me' })
}

export async function getSectionRoster(sectionId: string, schoolId: string): Promise<SectionRosterResponse> {
  return apiGet<SectionRosterResponse>(`/academics/sections/${sectionId}/students`, { schoolId })
}

/**
 * The school's staff directory counts, the same read People and Academics
 * make. GET /staff/summary?schoolId= (TenantAdmin, or the school's
 * Principal/VicePrincipal; anyone else gets 403 STAFF_SUMMARY_RESTRICTED).
 */
export async function getStaffSummary(schoolId: string): Promise<StaffSummaryDto & StaffTodayFields> {
  return apiGet<StaffSummaryDto & StaffTodayFields>('/staff/summary', { schoolId })
}

/** edforge#1770: left out when staff attendance is off or today is not marked. */
export interface StaffTodayFields {
  awayToday?: number
  notSignedInToday?: number
}

export interface UpcomingItem {
  kind: 'holiday' | 'event' | 'exam'
  title: string
  startDate: string
  endDate: string
}

/** GET /academics/attendance/school-calendar?view=upcoming (edforge#1770, behind acadPhoneReads). */
export async function getUpcoming(schoolId: string, limit = 5): Promise<UpcomingItem[]> {
  const res = await apiGet<{ items?: UpcomingItem[] }>('/academics/attendance/school-calendar', { schoolId, view: 'upcoming', limit })
  return res.items ?? []
}

/**
 * The year's closed exams, the stage whose results can be published once they
 * are generated (#756 §6.1 Exams card). One read with Today's wave:
 * GET /academics/exams?schoolId=&academicYearId=&status=closed.
 */
export async function getClosedExams(schoolId: string, academicYearId: string): Promise<ExamListResponseDto> {
  return apiGet<ExamListResponseDto>('/academics/exams', { schoolId, academicYearId, status: 'closed', limit: 100 })
}

/** An exam in progress with the marks still to enter (edforge#1770, behind acadExamReads). */
export interface ExamMarksProgress {
  examId: string
  examName: string
  marksLeft?: number
}

/** GET /academics/students?limit=1&total=true: a teacher is scoped server-side to the students of their own classrooms. */
export async function getMyStudentsTotal(schoolId: string): Promise<number | null> {
  const res = await apiGet<{ total?: number }>('/academics/students', { schoolId, limit: 1, total: true })
  return typeof res.total === 'number' ? res.total : null
}

/** GET /academics/exams?status=in_progress&progress=true: a teacher's marksLeft covers their own sections only. */
export async function getExamsMarksProgress(schoolId: string, academicYearId: string): Promise<ExamMarksProgress[]> {
  const res = await apiGet<{ items?: ExamMarksProgress[] }>('/academics/exams', { schoolId, academicYearId, status: 'in_progress', progress: true, limit: 100 })
  return res.items ?? []
}

export interface ExamMarksSummary {
  marksExpected: number
  marksEntered: number
  marksLeft: number
}

/** GET /academics/exams/:id?view=summary (scope mine for a teacher). */
export async function getExamMarksSummary(schoolId: string, examId: string): Promise<ExamMarksSummary> {
  return apiGet<ExamMarksSummary>(`/academics/exams/${examId}`, { schoolId, view: 'summary' })
}
