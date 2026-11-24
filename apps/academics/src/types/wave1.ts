/**
 * Academics Wave 1 contracts the backend serves today that published
 * @aibrains/shared-types 0.105.1 does not carry: course-rules.schema,
 * grade-level-rules.schema and the course additions.
 *
 * Delete this file when @aibrains/shared-types 0.106.0 is published, and
 * import these types from there instead.
 */
import type { AcademicSubjectDescriptor, CourseType, CreditType, UpdateCourseDto } from '@aibrains/shared-types'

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
