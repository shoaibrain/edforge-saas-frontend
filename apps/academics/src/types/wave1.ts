/**
 * Academics Wave 1 contracts the backend serves today that published
 * @aibrains/shared-types 0.105.1 does not carry: course-rules.schema,
 * grade-level-rules.schema, section-rules.schema, the course and section
 * additions, and the student, admission, merge and movement schemas.
 *
 * Delete this file when @aibrains/shared-types 0.106.0 is published, and
 * import these types from there instead.
 */
import type {
  AcademicSubjectDescriptor,
  CourseType,
  CreateEnrollmentDto,
  CreateFamilyDto,
  CreateSectionDto,
  CreateStudentDto,
  CreditType,
  EnrollmentType,
  SectionResponseDto,
  StudentProfileResponseDto,
  StudentResponseDto,
  StudentStatus,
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

// ---------------------------------------------------------------------------
// Students: login state, list sort, duplicates and merge (student.schema)
// ---------------------------------------------------------------------------

/** What the student read and the list add today: whether a portal login exists (no account id), a merged record, a test record. */
export interface StudentWave1Fields {
  hasLogin?: boolean
  mergedIntoStudentId?: string
  isTestRecord?: boolean
}

export type StudentWave1 = StudentResponseDto & StudentWave1Fields

export type StudentProfileWave1 = StudentProfileResponseDto & StudentWave1Fields

/** `name`: surname, given name; `grade`: the school's grade order, then name; `enrollmentDate`: oldest first. */
export type StudentListSort = 'name' | 'grade' | 'enrollmentDate'

export type StudentMatchReason = 'name_dob_exact' | 'name_dob_similar' | 'surname_dob' | 'name_phone' | 'guardian_phone'

export interface DuplicateCandidateStudent {
  studentId: string
  firstName: string
  lastName: string
  studentNumber?: string
  dateOfBirth: string
  currentGradeLevel: string
  status: StudentStatus
}

/** Records linked by a high or medium match, with each matching pair and why; strongest first. */
export interface DuplicateCandidateGroup {
  confidence: 'high' | 'medium'
  students: DuplicateCandidateStudent[]
  pairs: Array<{ studentIds: [string, string]; confidence: 'high' | 'medium'; reasonCodes: StudentMatchReason[] }>
}

export interface DuplicateCandidatesResponse {
  items: DuplicateCandidateGroup[]
  lastEvaluatedKey?: string
  hasMore: boolean
}

/** The path's student survives; `dryRun` reports what would move and writes nothing. */
export interface StudentMergeBody {
  schoolId: string
  duplicateStudentId: string
  reason?: string
  dryRun?: boolean
}

export interface StudentMergeResult {
  survivorStudentId: string
  duplicateStudentId: string
  dryRun: boolean
  /** Rows moved (or that would move), by entity type, e.g. ENROLLMENT, SEC_ENROLL, GRADE. */
  moved: Record<string, number>
  guardiansAdded: number
  survivorStatus: StudentStatus
}

// ---------------------------------------------------------------------------
// Student login (POST /academics/students/:id/account) and the historical read
// ---------------------------------------------------------------------------

/** Without `email`, the student's contact email is used. */
export interface StudentLoginBody {
  email?: string
}

export interface StudentLoginResult {
  studentId: string
  /** `invited`: a new account was made and its invitation emailed; `linked`: an existing account of the student was linked. */
  loginStatus: 'invited' | 'linked'
}

export interface HistoricalEnrollment {
  academicYearId: string
  gradeLevel: string
  status: string
  entryDate?: string
  exitWithdrawDate?: string
}

/** What a school the student left may still read: who they were and their enrollments there. */
export interface HistoricalStudent {
  historical: true
  studentId: string
  /** The school the student belongs to now. */
  schoolId: string
  /** The school asked about, which the student has left. */
  historicalSchoolId: string
  firstName: string
  lastName: string
  fullName: string
  studentNumber?: string
  emisStudentId?: string
  currentGradeLevel: string
  status: StudentStatus
  enrollmentDate?: string
  enrollmentsAtSchool: HistoricalEnrollment[]
}

// ---------------------------------------------------------------------------
// Admission, re-enroll and movements (admission.schema, enrollment.schema)
// ---------------------------------------------------------------------------

export type AdmissionEnrollment = Omit<CreateEnrollmentDto, 'studentId' | 'schoolId' | 'academicYearId'>

export type AdmissionFamily =
  | { familyId: string; relationshipNote?: string }
  | { create: Omit<CreateFamilyDto, 'schoolId'>; relationshipNote?: string }

/** A new student (`student`) or a returning one (`reEnrollStudentId`), the year's enrollment and the family, in one transaction. */
export interface AdmissionBody {
  /** A retry with the same id returns the admission already made. */
  requestId?: string
  student?: CreateStudentDto
  reEnrollStudentId?: string
  enrollment: AdmissionEnrollment
  family?: AdmissionFamily
  /** Admit although the duplicate check found a likely match. */
  confirmNewStudent?: boolean
}

export interface AdmissionResponse {
  studentId: string
  studentNumber: string
  enrollmentId: string
  familyId?: string
  outcome: 'admitted' | 're-enrolled'
}

/** A student who left (withdrawn, transferred, graduated or inactive) gets a new enrollment for the year on the same record. */
export interface ReEnrollStudentBody {
  gradeLevel: string
  entryDate: string
  enrollmentType?: 'returning'
  previousSchoolName?: string
  notes?: string
}

/** At most this many days between `from` and `to`. */
export const MOVEMENTS_MAX_DAYS = 400

export interface StudentMovement {
  kind: 'entry' | 'exit'
  date: string
  studentId: string
  studentName?: string
  gradeLevel: string
  academicYearId: string
  enrollmentId: string
  enrollmentType?: EnrollmentType
  previousSchoolName?: string
  exitStatus?: 'withdrawn' | 'transferred'
  exitWithdrawTypeDescriptor?: string
  exitCode?: string
  note?: string
}

export interface MovementsResponse {
  schoolId: string
  from: string
  to: string
  items: StudentMovement[]
  lastEvaluatedKey?: string
  hasMore: boolean
  total?: number
  /** Entries and exits in the whole range. */
  counts: { entries: number; exits: number }
}
