/**
 * The few shapes People reads that `@aibrains/shared-types` does not export:
 * the staff attendance conflict code and narrow views of the academics
 * section and school configuration responses.
 */
/** The code a stale attendance write is refused with (HTTP 409). */
export const STAFF_ATTENDANCE_VERSION_CONFLICT = 'STAFF_ATTENDANCE_VERSION_CONFLICT'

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
  staff?: Array<{ staffId: string; classroomPosition?: string; beginDate?: string; endDate?: string }>
  /** Ended assignments; `endDate` is the last day. */
  staffHistory?: Array<{ staffId: string; classroomPosition?: string; beginDate?: string; endDate: string }>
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
  /** The school day's start, HH:mm. */
  startTime?: string
  features?: { staffAttendance?: boolean } & Record<string, boolean | undefined>
}
