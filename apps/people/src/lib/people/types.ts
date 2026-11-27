/**
 * Response shapes the People module reads that the published
 * `@aibrains/shared-types` does not carry yet. They mirror the identity
 * service (school leave, staff attendance) and the academics sections list;
 * swap them for the shared types once the package is republished.
 */
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'

/** GET /schools/:schoolId/leave */
export interface SchoolLeaveResponse {
  items: LeaveRequestResponseDto[]
  truncated: boolean
}

export type StaffAttendanceStatus = 'present' | 'late' | 'half_day' | 'absent' | 'on_leave'

export interface StaffAttendanceEntry {
  staffId: string
  status: StaffAttendanceStatus
  checkIn?: string
  note?: string
}

export interface StaffAttendanceDay {
  schoolId: string
  date: string
  entries: StaffAttendanceEntry[]
  markedBy: string
  markedByName?: string
  markedAt: string
  version: number
}

/** GET /schools/:schoolId/staff-attendance */
export interface StaffAttendanceRange {
  enabled: boolean
  days: StaffAttendanceDay[]
}

/** The parts of an academics section (a classroom) People reads. */
export interface SectionLite {
  sectionId: string
  courseName?: string
  courseCode?: string
  sectionIdentifier?: string
  sectionNumber?: string
  gradeLevel?: string
  primaryTeacherId?: string
  coTeacherIds?: string[]
  staff?: Array<{ staffId: string; classroomPosition?: string; endDate?: string }>
  meetings?: Array<{ dayOfWeek: number; classPeriodId: string }>
  studentCount?: number
  enrolledCount?: number
  currentEnrollment?: number
  maxEnrollment?: number
}

/** GET /schools/:schoolId/configuration, the parts People reads. */
export interface SchoolConfigLite {
  schoolId: string
  schoolDays?: number[]
  features?: { staffAttendance?: boolean } & Record<string, boolean | undefined>
}
