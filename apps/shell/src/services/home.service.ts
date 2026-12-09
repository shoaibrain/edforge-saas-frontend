/**
 * Home Service
 *
 * Thin API wrapper for home page data aggregation.
 * Calls academics endpoints directly via @edforge/api-client
 * (the shell cannot import academics MFE internal modules).
 */

import { currentAcademicYearKey } from '@edforge/api-client/school-reads'
import type { AttendancePolicy, ExamListResponseDto, StaffSummaryDto } from '@aibrains/shared-types'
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
 * Every open classroom of the year, all pages: the set the Classrooms list
 * and the Active classrooms count use. The attendance overview also lists
 * old homeroom rows that have no course, so Home narrows it to this set.
 */
export async function getYearClassrooms(
  schoolId: string,
  academicYearId: string,
): Promise<TeacherSectionItem[]> {
  const items: TeacherSectionItem[] = []
  let cursor: string | undefined
  do {
    const page = await apiGet<{ items: TeacherSectionItem[]; lastEvaluatedKey?: string; hasMore?: boolean }>('/academics/sections', {
      schoolId,
      academicYearId,
      isActive: true,
      limit: 200,
      ...(cursor && { cursor }),
    })
    items.push(...(page.items ?? []))
    cursor = page.hasMore ? page.lastEvaluatedKey : undefined
  } while (cursor)
  return items
}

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
export async function getOwnStaffId(userId: string): Promise<string | null> {
  const user = await apiGet<{ staffId?: string | null }>(`/users/${encodeURIComponent(userId)}`)
  return user?.staffId || null
}

/**
 * The classrooms the user is teacher of record for this year: one page, filtered
 * by their staff id on the server (`teacherId` is the classroom's primaryTeacherId).
 */
export async function getMySections(schoolId: string, academicYearId: string, staffId: string): Promise<TeacherSectionItem[]> {
  const page = await apiGet<{ items?: TeacherSectionItem[] }>('/academics/sections', {
    schoolId,
    academicYearId,
    teacherId: staffId,
    isActive: true,
    limit: 50,
  })
  return page.items ?? []
}

export async function getSectionRoster(sectionId: string, schoolId: string): Promise<SectionRosterResponse> {
  return apiGet<SectionRosterResponse>(`/academics/sections/${sectionId}/students`, { schoolId })
}

/**
 * The school's staff directory counts, the same read People and Academics
 * make. GET /staff/summary?schoolId= (TenantAdmin, or the school's
 * Principal/VicePrincipal; anyone else gets 403 STAFF_SUMMARY_RESTRICTED).
 */
export async function getStaffSummary(schoolId: string): Promise<StaffSummaryDto> {
  return apiGet<StaffSummaryDto>('/staff/summary', { schoolId })
}

/**
 * The year's closed exams, the stage whose results can be published once they
 * are generated (#756 §6.1 Exams card). One read with Today's wave:
 * GET /academics/exams?schoolId=&academicYearId=&status=closed.
 */
export async function getClosedExams(schoolId: string, academicYearId: string): Promise<ExamListResponseDto> {
  return apiGet<ExamListResponseDto>('/academics/exams', { schoolId, academicYearId, status: 'closed', limit: 100 })
}
