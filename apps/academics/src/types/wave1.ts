/**
 * Academics Wave 1 contracts the backend serves today that published
 * @aibrains/shared-types 0.105.1 does not carry: course-rules.schema,
 * grade-level-rules.schema, section-rules.schema, the course and section
 * additions, the student, admission, merge and movement schemas, and the
 * student-import, family-search, sibling-dismissal and shared-contact schemas,
 * the grading-policy scheme on writes, bulk unfinalize, assessment edit and
 * delete, chronic absence, course archive, and closing and reopening a
 * classroom.
 *
 * Delete this file when @aibrains/shared-types 0.106.0 is published, and
 * import these types from there instead.
 */
import type {
  AcademicSubjectDescriptor,
  CourseFilterDto,
  CourseResponseDto,
  CourseType,
  CreateEnrollmentDto,
  CreateFamilyDto,
  CreateSectionDto,
  CreateStudentDto,
  CreditType,
  DivisionBand,
  EnrollmentType,
  FamilyResponseDto,
  GradingSchemeType,
  GuardianDirectoryItemDto,
  SectionResponseDto,
  StudentProfileResponseDto,
  StudentResponseDto,
  StudentSectionResponseDto,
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

/** `archived` is refused with COURSE_ARCHIVE_NOT_ENABLED while acadCourseArchive is off on the server. */
export type UpdateCourseBody = UpdateCourseDto & { isActive?: boolean; archived?: boolean }

/** Archived is apart from isActive: an archived course leaves the lists and takes no new classrooms. */
export type CourseWave1 = CourseResponseDto & { archived?: boolean; archivedAt?: string }

/** `archived`: 'true' lists only archived courses, 'any' both; absent leaves them out. */
export type CourseListFilter = CourseFilterDto & { archived?: 'true' | 'any' }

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
  /** Stored always; the school's daily register follows it only under acadRegisterSections. */
  keepsDailyRegister?: boolean
}

export type CreateSectionBody = CreateSectionDto & SectionWriteFields

export type UpdateSectionBody = UpdateSectionDto &
  SectionWriteFields & {
    /** First day a staff or timetable change applies (default today); never later than today. */
    effectiveDate?: string
    /** The `version` the editor read; a stale one is refused with 409 SECTION_VERSION_CONFLICT. */
    expectedVersion?: number
  }

export type SectionStatus = 'open' | 'closed'
export type SectionCloseReason = 'end_of_year' | 'merged' | 'created_by_mistake' | 'other'

/** The section as the server returns it now; `meetings` is empty on classrooms saved with one period for every day. */
export type SectionWave1 = SectionResponseDto & {
  /** Moves on every save (backend PR 1745); absent before that deploy. */
  version?: number
  meetings?: SectionMeeting[]
  staff?: Array<SectionStaff & { beginDate?: string }>
  educationalEnvironment?: EducationalEnvironment
  instructionLanguage?: string
  keepsDailyRegister?: boolean
  /** A closed classroom is read-only; apart from isActive (soft delete). */
  status?: SectionStatus
  closedAt?: string
  /** The classroom's last day, when closed. */
  endDate?: string
  closeReason?: SectionCloseReason
}

// ---------------------------------------------------------------------------
// Close and reopen a classroom (POST /sections/:id/close, /reopen)
// ---------------------------------------------------------------------------

export interface CloseSectionBody {
  /** The last day, today or earlier (default today). */
  endDate?: string
  reason: SectionCloseReason
  note?: string
  /** Students moved to another open classroom of the same course and year first; at most 20 moves of 500. */
  moves?: Array<{ studentIds: string[]; toSectionId: string }>
  /** End every other student's place on endDate (default true). */
  endRemaining?: boolean
}

export interface CloseSectionResponse {
  section: SectionWave1
  moved: number
  ended: number
}

export interface ReopenSectionBody {
  note?: string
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
  | SectionIssue<'SECTION_PERIOD_OUTSIDE_BELL', 'error', { classPeriodIds?: string[]; bellScheduleName?: string }>
  | SectionIssue<'SECTION_TEACHER_CLASH', 'error' | 'warning', MeetingMeta & { staffId: string; sectionId: string }>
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
// Flag-gated student writes: classroom roll numbers (acadRollNumbers) and
// test records (acadTestRecords)
// ---------------------------------------------------------------------------

/** One transaction of 100 items: the classroom's roll token, one update per roll, one audit row. */
export const SECTION_ROLL_NUMBERS_MAX_ITEMS = 98

export const ROLL_NUMBER_MAX_LENGTH = 10

/** `null` clears a roll. A roll is unique among the classroom's current students, ignoring case. */
export interface RollNumberItem {
  studentId: string
  rollNumber: string | null
}

export interface SectionRollNumbersResponse {
  sectionId: string
  updated: number
  items: RollNumberItem[]
}

/** The roster's students carry their roll number in the classroom. */
export type RosterStudentWave1 = StudentSectionResponseDto & { rollNumber?: string }

/** A marked student is left out of the enrolled counts and the official reporting snapshot. */
export interface StudentTestRecordBody {
  schoolId: string
  isTestRecord: boolean
  reason?: string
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

// ---------------------------------------------------------------------------
// Generic student import (student-import.schema): dry run, background job,
// row outcomes and saved column mappings
// ---------------------------------------------------------------------------

/** A dry run reads up to this many rows; a background job takes as many. */
export const GENERIC_IMPORT_MAX_ROWS = 1000

/** Rows as the template names them: firstName, lastName, birthDate (YYYY-MM-DD), gender, gradeLevel, guardianName, guardianPhone, guardianEmail. */
export interface GenericStudentImportBody {
  students: Array<Record<string, string>>
  schoolId: string
  /** Classify every row and write nothing. */
  dryRun?: boolean
  /** Queue a job (202 with its id); needed to enroll on import. */
  background?: boolean
  /** Enroll each created student into this active year (background only); on a dry run, returning students are classified for it. */
  enrollInAcademicYearId?: string
}

export type ImportRowOutcome = 'new' | 'update' | 'fix' | 'skip'

export type ImportRowReasonCode =
  | 'empty_row'
  | 'first_name_required'
  | 'last_name_required'
  | 'birth_date_invalid'
  | 'gender_unknown'
  | 'grade_required'
  | 'repeated_in_file'
  | 'already_here'
  | 'possible_duplicate'
  | 'create_failed'
  | 'enrollment_failed'
  | 'returning_student'
  | 'returning_needs_year'
  | 'ambiguous_match'
  | 'reenroll_failed'
  | 'section_needs_year'
  | 'section_not_found'
  | 'section_enroll_failed'
  | 'relationship_unknown'

export interface ImportRowReason {
  code: ImportRowReasonCode
  field?: string
  message: string
  /** The existing record(s) the row matched. */
  studentIds?: string[]
  /** For repeated_in_file: the earlier row. */
  otherRow?: number
}

export interface ImportRowResult {
  /** 1-based data row of the `students` array sent. */
  row: number
  outcome: ImportRowOutcome
  reasons: ImportRowReason[]
  /** The record written (apply) or matched (skip). */
  studentId?: string
}

export interface GenericImportResult {
  dryRun: boolean
  imported: number
  enrolled: number
  skipped: number
  errors: Array<{ row: number; field: string; message: string }>
  rows: ImportRowResult[]
  counts: Record<ImportRowOutcome, number>
  /** Students placed in their section's classrooms. */
  placed?: number
}

export interface GenericImportJobAck {
  jobId: string
  status: 'queued'
  totalRows: number
  schoolId: string
  enrollInAcademicYearId?: string
}

type ImportJobStatus = 'queued' | 'running' | 'succeeded' | 'failed'

/** GET /academics/students/import/jobs/:jobId; the list leaves `rowOutcomes` out. */
export interface GenericImportJob {
  jobId: string
  schoolId: string
  status: ImportJobStatus
  totalRows: number
  enrollInAcademicYearId?: string
  studentsCreated: number
  studentsEnrolled: number
  failed: number
  skipped: number
  createdAt: string
  completedAt?: string
  error?: string
  rowOutcomes?: ImportRowResult[]
  /** Messages were shortened or rows left out to fit the job record. */
  rowOutcomesTruncated?: boolean
}

export interface GenericImportJobList {
  items: GenericImportJob[]
  nextCursor?: string
}

export type ImportMappingField =
  | 'firstName'
  | 'lastName'
  | 'fullName'
  | 'dateOfBirth'
  | 'gender'
  | 'gradeLevel'
  | 'section'
  | 'reportingId'
  | 'guardianName'
  | 'guardianPhone'
  | 'guardianEmail'
  | 'guardianRelationship'

/** PUT /academics/schools/:schoolId/import-mappings/:source — the file header each field reads from. */
export interface SaveImportMappingBody {
  label?: string
  columns: Partial<Record<ImportMappingField, string>>
}

export interface ImportMapping {
  source: string
  label?: string
  columns: Partial<Record<ImportMappingField, string>>
  updatedBy: string
  updatedAt: string
}

export interface ImportMappingList {
  items: ImportMapping[]
}

export interface ImportUndoBody {
  schoolId: string
  dryRun?: boolean
  /** The job row to start from (1-based). */
  fromRow?: number
}

type ImportUndoReasonCode =
  | 'not_created_by_job'
  | 'already_removed'
  | 'has_attendance'
  | 'has_marks'
  | 'has_exam_records'
  | 'has_money'
  | 'money_unchecked'
  | 'check_incomplete'
  | 'remove_failed'

export interface ImportUndoRow {
  /** The job's row number. */
  row: number
  studentId: string
  /** remove: removed; keep: refused; skip: already removed. */
  outcome: 'remove' | 'keep' | 'skip'
  reasons: Array<{ code: ImportUndoReasonCode; message: string }>
}

/** importUndoResultSchema (@aibrains/shared-types 0.126). */
export interface ImportUndoResult {
  jobId: string
  dryRun: boolean
  removed: number
  rows: ImportUndoRow[]
  counts: { remove: number; keep: number; skip: number }
  /** More of the job's created students remain from this row. */
  nextFromRow?: number
  outcomesTruncated: boolean
}

// ---------------------------------------------------------------------------
// Families: search, dismissed sibling suggestions (family.schema)
// ---------------------------------------------------------------------------

export type FamilySearchMatch = 'guardian_phone' | 'guardian_name' | 'child_name' | 'student_number' | 'family_name'

/** A family group with every child in it, or a matched child in no family (`family: null`); guardians as the directory gives them. */
export interface FamilySearchItem {
  family: FamilyResponseDto | null
  children: Array<{ studentId: string; firstName: string; lastName: string; studentNumber?: string; gradeLevel?: string; status: string }>
  guardians: GuardianDirectoryItemDto[]
  matchedOn: FamilySearchMatch[]
}

export interface FamilySearchPage {
  items: FamilySearchItem[]
  lastEvaluatedKey?: string
  hasMore: boolean
  total: number
}

export interface SiblingDismissal {
  /** The sorted student ids joined by commas: the Families tab's suggestion key. */
  key: string
  studentIds: string[]
  dismissedBy: string
  dismissedAt: string
}

export interface SiblingDismissalList {
  items: SiblingDismissal[]
  total: number
}

// ---------------------------------------------------------------------------
// Shared contacts (shared-contact.schema): one guardian linked across siblings
// ---------------------------------------------------------------------------

export interface SharedContactMember {
  studentId: string
  guardianId: string
}

export interface SharedContact {
  contactUniqueId: string
  schoolId: string
  firstName: string
  lastName: string
  members: Array<SharedContactMember & { relationship: string; studentFirstName: string; studentLastName: string }>
  /** Guardian rows this call wrote. */
  updated: number
}

// ---------------------------------------------------------------------------
// Grading policy writes: 0.105.1 reads schemeType and divisions but its create
// and update schemas leave them out
// ---------------------------------------------------------------------------

export interface GradingPolicySchemeFields {
  schemeType?: GradingSchemeType
  /** Bands by aggregate percent, highest first; below the lowest band fails. */
  divisions?: DivisionBand[]
}

// ---------------------------------------------------------------------------
// Grades: reopen a classroom's finalized term, edit or delete an assessment
// ---------------------------------------------------------------------------

export interface BulkUnfinalizeBody {
  sectionId: string
  termId: string
  schoolId: string
  /** Kept on each grade's audit row; at most 500 characters. */
  reason?: string
}

export interface BulkUnfinalizeResult {
  unfinalized: number
  notFinal: number
  errors: Array<{ studentId: string; courseId: string; error: string }>
}

/** The classroom term an assessment column belongs to. */
export interface AssessmentRef {
  schoolId: string
  sectionId: string
  courseId: string
  termId: string
}

/** At least one of the name, points or due date; `dueDate: null` clears it. */
export interface UpdateAssessmentBody extends AssessmentRef {
  assignmentName?: string
  possiblePoints?: number
  dueDate?: string | null
}

export interface AssessmentChangeResult {
  assignmentId: string
  /** Grades renamed, repointed, or with the assessment removed. */
  changed: number
  errors: Array<{ studentId: string; error: string }>
}

// ---------------------------------------------------------------------------
// Learning standards (learning-standard.schema): frameworks, their standards,
// coverage, the framework import and the course standards move. Reads and dry
// runs are always served; every write waits for `acadStandards`.
// ---------------------------------------------------------------------------

export interface ContentStandardImport {
  importVersion: number
  importedAt: string
  importedBy: string
  rows: number
  created: number
  updated: number
  unchanged: number
}

/** A published framework, one version of it, held by the school. */
export interface ContentStandard {
  contentStandardId: string
  schoolId: string
  title: string
  version: string
  publisher?: string
  publicationYear?: number
  beginDate?: string
  endDate?: string
  lastImport?: ContentStandardImport
  createdAt: string
  updatedAt: string
  updatedBy: string
}

export interface ContentStandardList {
  items: ContentStandard[]
}

/** Title and version name the framework; the same pair again is CONTENT_STANDARD_EXISTS. */
export interface CreateContentStandardBody {
  title: string
  version: string
  publisher?: string
  publicationYear?: number
}

export type LearningStandardCategory = 'competency' | 'outcome'

/** `gradeLevels` are the school's own labels; a standard with no child is an outcome. */
export interface LearningStandard {
  learningStandardId: string
  contentStandardId: string
  schoolId: string
  learningStandardItemCode: string
  description: string
  academicSubjectDescriptor?: string
  gradeLevels: string[]
  parentLearningStandardId?: string
  learningStandardCategory?: LearningStandardCategory
  createdAt: string
  updatedAt: string
  updatedBy: string
}

/** Every standard of the school, sorted by code; not paged. */
export interface LearningStandardList {
  items: LearningStandard[]
}

/** Per active course with standards and per grade: outcomes it plans to cover, and those this year's classwork and exams checked. */
export interface StandardsCoverageRow {
  courseId: string
  courseCode: string
  courseName: string
  gradeLevel: string
  aligned: number
  assessed: number
  alignedOutcomeIds: string[]
  assessedOutcomeIds: string[]
  evidence: { classworkItems: number; examPapers: number }
}

export interface StandardsCoverageResponse {
  schoolId: string
  academicYearId: string
  courses: StandardsCoverageRow[]
}

/** At most this many rows in one framework import. */
export const LEARNING_STANDARD_IMPORT_MAX_ROWS = 2000

export type LearningStandardImportErrorCode = 'invalid_row' | 'duplicate_code' | 'parent_not_found' | 'parent_cycle' | 'too_many_rows' | 'csv_unreadable'

export interface LearningStandardImportBody {
  format: 'csv'
  csv: string
  dryRun?: boolean
}

export interface LearningStandardImportResult {
  contentStandardId: string
  dryRun: boolean
  importVersion: number
  rows: number
  created: number
  updated: number
  unchanged: number
  /** The framework's standards the file does not mention; kept. */
  notInFile: number
  items: Array<{ learningStandardItemCode: string; learningStandardId: string; outcome: 'created' | 'updated' | 'unchanged' }>
  /** Row 0 is the file itself. */
  errors: Array<{ row: number; code: LearningStandardImportErrorCode; field?: string; message: string }>
}

/** A dry run unless `confirm`; `detail` adds the per-course report. */
export interface CourseStandardsMigrationBody {
  confirm?: boolean
  detail?: boolean
}

export interface CourseStandardsMigrationCourse {
  courseId: string
  courseCode: string
  matched: Array<{ standardCode: string; learningStandardId: string }>
  unmatched: Array<{ standardCode: string; reason: 'not_found' | 'ambiguous' }>
}

export interface CourseStandardsMigrationResult {
  dryRun: boolean
  coursesWithCopiedStandards: number
  migrated: number
  matched: number
  notFound: number
  ambiguous: number
  courses?: CourseStandardsMigrationCourse[]
}

/** The course read and write field for the catalogue's standards; `standards[]` copies labels. */
export interface CourseStandardIds {
  learningStandardIds?: string[]
}

// ---------------------------------------------------------------------------
// Student documents (student-document.schema), the transfer certificate on a
// leaver's enrollment (enrollment.schema), classwork scheduling and classwork
// files (classwork.schema). Reads are always served; documents wait for
// `acadStudentDocuments`, the certificate for `acadTransferCertificate`,
// `scheduledAt` for `acadClassworkSchedule` and files for
// `acadClassworkAttachments`.
// ---------------------------------------------------------------------------

/** Both uploads take files up to 20 MB. */
export const ACADEMIC_FILE_MAX_BYTES = 20 * 1024 * 1024

export type StudentDocumentType = 'photo' | 'birth_certificate' | 'transfer_certificate' | 'other'

export const STUDENT_DOCUMENT_CONTENT_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'] as const

/** A photo is an image and has no number. */
export interface AddStudentDocumentBody {
  documentType: StudentDocumentType
  fileName: string
  fileType: string
  fileSize: number
  /** The certificate's number. */
  issuerDocumentIdentificationCode?: string
  documentTitle?: string
}

export interface StudentDocument {
  documentId: string
  studentId: string
  schoolId: string
  documentType: StudentDocumentType
  fileName: string
  fileType: string
  fileSize: number
  issuerDocumentIdentificationCode?: string
  documentTitle?: string
  status: 'pending' | 'ready'
  uploadedAt: string
  uploadedBy: string
  /** Signed for ten minutes on the list. */
  downloadUrl?: string
}

/** PUT the bytes to `uploadUrl` (same Content-Type) within `uploadExpiresIn` seconds, then complete. */
export interface AddStudentDocumentResult {
  document: StudentDocument
  uploadUrl: string
  uploadExpiresIn: number
}

/** Ready documents only, newest first. */
export interface StudentDocumentList {
  items: StudentDocument[]
}

/** The certificate a school issues to a leaver; the number is unique at the school. */
export interface TransferCertificate {
  transferCertificateNumber: string
  issueDate: string
}

export const ATTACHMENT_CONTENT_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const

export const CLASSWORK_MAX_ATTACHMENTS = 10

/** A file (signed `downloadUrl` on the list) or a link (`fileUrl`). */
export interface ClassworkAttachment {
  attachmentId: string
  kind?: 'file' | 'link'
  fileName: string
  fileType: string
  fileUrl?: string
  fileSize?: number
  downloadUrl?: string
}

export interface AddClassworkFileBody {
  kind: 'file'
  fileName: string
  fileType: string
  fileSize: number
}

export interface AddClassworkAttachmentResult {
  attachment: ClassworkAttachment
  uploadUrl?: string
  uploadExpiresIn?: number
}

export interface ClassworkAttachmentList {
  items: ClassworkAttachment[]
}
