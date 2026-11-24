/**
 * Academics Wave 1 contracts the backend serves today that published
 * @aibrains/shared-types 0.105.1 does not carry: course-rules.schema,
 * grade-level-rules.schema, section-rules.schema and the course and section
 * additions.
 *
 * Delete this file when @aibrains/shared-types 0.106.0 is published, and
 * import these types from there instead.
 */
import type {
  AcademicSubjectDescriptor,
  CourseType,
  CreateSectionDto,
  CreditType,
  SectionResponseDto,
  UpdateCourseDto,
  UpdateSectionDto,
} from '@aibrains/shared-types'

export type CourseRequirement = 'compulsory' | 'optional' | 'school_added'

// ---------------------------------------------------------------------------
// Course rules (POST /academics/courses/validate, create and update refusals)
// ---------------------------------------------------------------------------

export type CourseRuleField =
  | 'courseCode'
  | 'courseName'
  | 'gradeLevels'
  | 'academicSubject'
  | 'creditType'
  | 'credits'
  | 'prerequisites'
  | 'corequisites'

export interface GradeSectionCount {
  grade: string
  sectionCount: number
}

export interface CourseDuplicateMatch {
  courseId: string
  courseCode: string
  courseName: string
  gradeLevels: string[]
}

interface IssueBase<C extends string, S extends 'error' | 'warning', M> {
  code: C
  severity: S
  field?: CourseRuleField
  message: string
  meta: M
}

export type CourseRuleIssue =
  | IssueBase<'COURSE_CODE_TAKEN', 'error', { existingCourseId: string; suggestion?: string }>
  | IssueBase<'COURSE_GRADE_NOT_OFFERED', 'error', { grades: string[] }>
  | IssueBase<'COURSE_GRADE_HAS_SECTIONS', 'error', { grades: GradeSectionCount[] }>
  | IssueBase<'COURSE_PREREQ_CYCLE', 'error', { cycle: string[] }>
  | IssueBase<'COURSE_PREREQ_COREQ_OVERLAP', 'error', { courseIds: string[] }>
  | IssueBase<'COURSE_CREDIT_TYPE_MISMATCH', 'error', { courseType: CourseType; creditType: CreditType; allowed: CreditType[] }>
  | IssueBase<'COURSE_HAS_ACTIVE_SECTIONS', 'error', { sectionCount: number }>
  | IssueBase<'SECTION_STUDENT_GRADE_NOT_IN_COURSE', 'error', { studentGrade?: string; courseGrades: string[] }>
  | IssueBase<'COURSE_POSSIBLE_DUPLICATE', 'warning', { matches: CourseDuplicateMatch[] }>
  | IssueBase<'COURSE_GRADE_OUTSIDE_BAND', 'warning', { academicSubject: AcademicSubjectDescriptor; band: string[]; outside: string[] }>
  | IssueBase<'COURSE_CREDITS_NOT_EXPECTED', 'warning', { credits: number }>
  | IssueBase<'COURSE_CREDITS_DIFFER_FROM_DEFAULT', 'warning', { credits: number; academicSubject: AcademicSubjectDescriptor; defaults: Array<{ grade: string; creditHours: number }> }>

export type CourseRuleCode = CourseRuleIssue['code']

/** The course fields the rules read; each is checked only when present. */
export interface CourseRuleDraft {
  courseCode?: string
  courseName?: string
  gradeLevels?: string[]
  academicSubject?: AcademicSubjectDescriptor
  subjectArea?: string
  courseType?: CourseType
  creditType?: CreditType
  credits?: number
}

export type ValidateCourseRequest =
  | { mode: 'create'; schoolId: string; course: CourseRuleDraft }
  | { mode: 'update'; schoolId: string; courseId: string; course: Omit<CourseRuleDraft, 'courseCode'> }

export interface ValidateCourseResponse {
  errors: CourseRuleIssue[]
  warnings: CourseRuleIssue[]
}

export interface CourseCodeAvailabilityResponse {
  available: boolean
  existingCourseId?: string
  /** A free code close to the one asked for, when it is taken. */
  suggestion?: string
}

export interface CourseImpactResponse {
  /** Every active section of the course, in any year. */
  activeSectionCount: number
  /** Active sections holding students of each grade; grades with none are left out. */
  activeSectionsByGrade: GradeSectionCount[]
  examCount: number
  /** Active sections placed on the timetable. */
  timetableSlots: number
}

export interface CourseUsageItem {
  courseId: string
  offeringCount: number
  activeSectionCount: number
  teacherCount: number
  enrolledStudentCount: number
}

/** Courses with no offering and no active section in the year are left out. */
export interface CourseUsageResponse {
  academicYearId: string
  items: CourseUsageItem[]
}

/** `archived` is left out on purpose: archive is flag-gated and can't be undone once the flag is on. */
export type UpdateCourseBody = UpdateCourseDto & { isActive?: boolean }

// ---------------------------------------------------------------------------
// GET /academics/grade-level-rules
// ---------------------------------------------------------------------------

export interface CurriculumSubjectRule {
  key: string
  label: string
  academicSubjects: AcademicSubjectDescriptor[]
}

export interface CurriculumOptionalGroup {
  key: string
  label: string
  choose: number
  academicSubjects: AcademicSubjectDescriptor[]
}

export interface CurriculumStream {
  key: string
  label: string
  academicSubjects: AcademicSubjectDescriptor[]
}

export interface CurriculumCreditHours {
  academicSubject: AcademicSubjectDescriptor
  grades: string[]
  creditHours: number
}

export interface CurriculumBand {
  key: string
  label: string
  /** Canonical grade codes, in order. */
  grades: string[]
  creditBearing: boolean
  compulsory: CurriculumSubjectRule[]
  optionalGroups: CurriculumOptionalGroup[]
  streams: CurriculumStream[]
  creditHourDefaults: CurriculumCreditHours[]
}

export interface GradeLevelRulesResponse {
  schoolId: string
  archetype: string | null
  version: string | null
  curriculumRef?: string
  requirementLabels: Partial<Record<CourseRequirement, string>>
  /** Empty when the archetype is unresolved. */
  bands: CurriculumBand[]
}

// ---------------------------------------------------------------------------
// Sections: meetings, staff positions, environment, language (course-section.schema)
// ---------------------------------------------------------------------------

/** One weekly meeting; `dayOfWeek` is the school configuration's day number, 0 = Sunday. */
export interface SectionMeeting {
  dayOfWeek: number
  classPeriodId: string
}

/** Ed-Fi ClassroomPositionDescriptor codes. */
export type ClassroomPosition = 'TeacherOfRecord' | 'AssistantTeacher' | 'SupportTeacher' | 'SubstituteTeacher'

export interface SectionStaff {
  staffId: string
  classroomPosition: ClassroomPosition
}

export type EducationalEnvironment = 'Classroom' | 'Laboratory' | 'Virtual/Online' | 'Independent study'

/** What a create or an update can send beside today's fields; `staff` must name primaryTeacherId as the one TeacherOfRecord. */
export interface SectionWriteFields {
  meetings?: SectionMeeting[]
  staff?: SectionStaff[]
  educationalEnvironment?: EducationalEnvironment
  /** ISO 639-2, e.g. `eng`, `nep`. */
  instructionLanguage?: string
}

export type CreateSectionBody = CreateSectionDto & SectionWriteFields

export type UpdateSectionBody = UpdateSectionDto &
  SectionWriteFields & {
    /** First day a staff or timetable change applies (default today); never later than today. */
    effectiveDate?: string
  }

/** The section as the server returns it now; `meetings` is empty on classrooms saved with one period for every day. */
export type SectionWave1 = SectionResponseDto & {
  meetings?: SectionMeeting[]
  staff?: Array<SectionStaff & { beginDate?: string }>
  educationalEnvironment?: EducationalEnvironment
  instructionLanguage?: string
}

// ---------------------------------------------------------------------------
// Section rules (POST /academics/sections/check, create and update refusals)
// ---------------------------------------------------------------------------

export type SectionRuleField =
  | 'academicYearId'
  | 'courseId'
  | 'sectionNumber'
  | 'primaryTeacherId'
  | 'staff'
  | 'locationId'
  | 'meetings'
  | 'maxEnrollment'
  | 'effectiveDate'

interface SectionIssue<C extends string, S extends 'error' | 'warning', M> {
  code: C
  severity: S
  field?: SectionRuleField
  message: string
  meta: M
}

type MeetingMeta = { dayOfWeek: number; classPeriodId: string }

export type SectionRuleIssue =
  | SectionIssue<'SECTION_YEAR_CLOSED', 'error', { academicYearId: string; status: string }>
  | SectionIssue<'SECTION_COURSE_INACTIVE', 'error', { courseId: string }>
  | SectionIssue<'COURSE_ARCHIVED', 'error', { courseId: string }>
  | SectionIssue<'SECTION_IDENTIFIER_TAKEN', 'error', { existingSectionId: string; suggestion: string }>
  | SectionIssue<'SECTION_STAFF_DUPLICATE', 'error', { staffIds: string[] }>
  | SectionIssue<'SECTION_TEACHER_OF_RECORD_REQUIRED', 'error', { count: number }>
  | SectionIssue<'SECTION_STAFF_CONFLICT', 'error', { fields: Array<'primaryTeacherId' | 'coTeacherIds'> }>
  | SectionIssue<'SECTION_MEETING_DUPLICATE', 'error', MeetingMeta>
  | SectionIssue<'SECTION_MEETING_NOT_SCHOOL_DAY', 'error', MeetingMeta & { schoolDays: number[] }>
  | SectionIssue<'SECTION_TEACHER_CLASH', 'error', MeetingMeta & { staffId: string; sectionId: string }>
  | SectionIssue<'SECTION_ROOM_CLASH', 'error', MeetingMeta & { locationId: string; sectionId: string }>
  | SectionIssue<'SECTION_CAPACITY_BELOW_ENROLLMENT', 'error', { maxEnrollment: number; enrolled: number }>
  | SectionIssue<'SECTION_EFFECTIVE_DATE_IN_FUTURE', 'error', { effectiveDate: string }>
  | SectionIssue<'SECTION_MEETINGS_DIFFER_FROM_COURSE', 'warning', { placed: number; periodsPerWeek: number }>
  | SectionIssue<'SECTION_TEACHER_OVERLOADED', 'warning', { staffId: string; periods: number; limit: number }>

export type SectionRuleCode = SectionRuleIssue['code']

export type CheckSectionRequest =
  | { mode: 'create'; section: Partial<CreateSectionBody> & { schoolId: string } }
  | { mode: 'update'; schoolId: string; sectionId: string; section: UpdateSectionBody }

export interface CheckSectionResponse {
  errors: SectionRuleIssue[]
  warnings: SectionRuleIssue[]
}

export interface SectionIdentifierAvailabilityQuery {
  schoolId: string
  courseId: string
  academicYearId: string
  identifier?: string
  excludeSectionId?: string
}

export interface SectionIdentifierAvailabilityResponse {
  /** Absent when no identifier was asked about. */
  available?: boolean
  existingSectionId?: string
  nextIdentifier: string
}

export interface SectionAvailabilityQuery {
  schoolId: string
  academicYearId: string
  termId?: string
  /** At most 10. */
  staffIds?: string[]
  locationId?: string
  excludeSectionId?: string
}

export interface SectionBusyCell extends SectionMeeting {
  reason: 'teacher' | 'room'
  sectionId: string
  /** e.g. "7A Science". */
  label: string
  staffId?: string
}

export interface SectionAvailabilityResponse {
  schoolDays: number[]
  classPeriods: Array<{ classPeriodId: string; classPeriodName?: string }>
  busy: SectionBusyCell[]
  free: SectionMeeting[]
}

export interface SectionImpactResponse {
  sectionId: string
  enrolledStudents: number
  attendanceDays: number
  gradeRecords: number
  classworkItems: number
  /** Once attendance or marks exist the identifier is the classroom's record name and stays as it is. */
  identifierLocked: boolean
  firstRecordDate?: string
}

// ---------------------------------------------------------------------------
// Section roster: who can join, batch enroll, move, class list PDF, grade report
// ---------------------------------------------------------------------------

export type SectionEligibleReason =
  | 'STUDENT_NOT_ACTIVE'
  | 'STUDENT_NOT_ENROLLED_FOR_YEAR'
  | 'SECTION_COURSE_ALREADY_TAKEN'
  | 'SECTION_STUDENT_CLASH'

export interface SectionEligibleStudent {
  studentId: string
  studentName?: string
  studentNumber?: string
  currentGradeLevel?: string
  /** The student's enrollment status for the classroom's year. */
  enrollmentStatus: string
  eligible: boolean
  reason?: SectionEligibleReason
  /** The other classroom, with the shared day and period for a clash. */
  meta?: { sectionId: string; dayOfWeek?: number; classPeriodId?: string }
}

export interface SectionEligibleStudentsResponse {
  sectionId: string
  /** The course's grades; empty means every grade is listed. */
  courseGrades: string[]
  items: SectionEligibleStudent[]
  total: number
}

export interface SectionBatchEnrollResponse {
  results: Array<{ studentId: string; status: 'enrolled' | 'refused'; code?: string; message?: string }>
}

/** At most this many students per batch request. */
export const SECTION_BATCH_ENROLL_MAX = 100

export interface MoveSectionStudentBody {
  toSectionId: string
  reason?: string
  effectiveDate?: string
}

export interface SectionMoveResponse {
  studentId: string
  fromSectionId: string
  toSectionId: string
  effectiveDate: string
}

export interface SectionRosterPdfQuery {
  include?: Array<'studentId' | 'grade'>
  order?: 'name' | 'studentId' | 'grade'
  /** Print only these students; at most 500. */
  students?: string[]
  /** The school day printed on the list. */
  printedOn?: string
}

export interface SectionGradeMismatchReport {
  schoolId: string
  academicYearId?: string
  sectionsChecked: number
  studentsChecked: number
  mismatchCount: number
  sections: Array<{
    sectionId: string
    sectionName: string
    courseId: string
    courseName?: string
    academicYearId: string
    courseGrades: string[]
    students: Array<{ studentId: string; studentName?: string; studentNumber?: string; gradeLevel?: string }>
  }>
}
