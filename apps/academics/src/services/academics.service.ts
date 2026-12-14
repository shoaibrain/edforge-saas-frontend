/**
 * Academics Service
 *
 * Service for student management with CRUD operations.
 * Uses types from @aibrains/shared-types (single source of truth).
 */

import type { BulkRowOutcome } from '../lib/attendance-outcomes'
import { readApiError } from '@edforge/api-client/errors'
import { assertComponentSum } from '../lib/exams/score-errors'
import axios from 'axios'
import { api, apiGet, apiPost, apiPut, apiPatch, apiDelete } from '../lib/api'
import type { AttendanceBacklogResponseDto, ContactListPageDto } from '@aibrains/shared-types'
import type {
  ExamResponseDto,
  ExamListResponseDto,
  CreateExamDto,
  UpdateExamDto,
  ExamStatus,
  ExamStatusTransitionDto,
  ExamCourseResponseDto,
  CreateExamCourseDto,
  UpdateExamCourseDto,
  ExamScoreResponseDto,
  CreateExamScoreDto,
  UpdateExamScoreDto,
  BulkExamScoreDto,
  BulkExamScoreResponseDto,
  ResultCardResponseDto,
  ResultCardListResponseDto,
  GuardianDirectoryPageDto,
  GuardianDirectoryQueryDto,
  GuardianLinkResultDto,
  AttendancePolicy,
  CalendarBlockListItemDto,
  CalendarBlockListResponseDto,
} from '@aibrains/shared-types'

// ============================================================================
// DEBUG INSTRUMENTATION
// ============================================================================

const DEBUG = typeof localStorage !== 'undefined' && localStorage.getItem('edforge-debug') === 'true';

// ============================================================================
// TYPES - Import from @aibrains/shared-types
// ============================================================================

// Re-export types for convenience
export type {
  StudentResponseDto,
  StudentListResponseDto,
  StudentProfileResponseDto,
  StudentFilterDto,
  CreateStudentDto,
  UpdateStudentDto,
  StudentStatus,
  CreateEnrollmentDto,
  EnrollmentResponseDto,
  EnrollmentSummaryDto,
  WithdrawStudentDto,
  TransferStudentDto,
  EnrollmentStatus,
  EnrollmentType,
  CourseResponseDto,
  CourseListResponseDto,
  CourseFilterDto,
  CreateCourseDto,
  UpdateCourseDto,
  CourseSubjectArea,
  CourseType,
  CreditType,
  CourseDuration,
  SectionResponseDto,
  SectionListResponseDto,
  SectionFilterDto,
  CreateSectionDto,
  UpdateSectionDto,
  SectionRosterResponseDto,
  StudentSectionResponseDto,
  EnrollStudentInSectionDto,
  CourseOfferingResponseDto,
  CourseOfferingListResponseDto,
  CourseOfferingFilterDto,
  CreateCourseOfferingDto,
  UpdateCourseOfferingDto,
  ClassPeriodResponseDto,
  ClassPeriodListResponseDto,
  LocationResponseDto,
  LocationListResponseDto,
  ClassworkItemResponseDto,
  ClassworkTopicResponseDto,
  SectionClassworkResponseDto,
  CreateClassworkItemDto,
} from '@aibrains/shared-types'

// Import for internal use
import type {
  AttendancePolicyResponseDto,
  StudentAttendanceSummaryDto,
  PresenceLockResponseDto,
  StudentResponseDto,
  StudentListResponseDto,
  StudentListInclude,
  StudentProfileResponseDto,
  StudentFilterDto,
  CreateStudentDto,
  UpdateStudentDto,
  CreateEnrollmentDto,
  EnrollmentResponseDto,
  CourseResponseDto,
  CourseListResponseDto,
  CourseFilterDto,
  CreateCourseDto,
  SectionResponseDto,
  SectionListResponseDto,
  SectionFilterDto,
  SectionRosterResponseDto,
  StudentSectionResponseDto,
  CourseOfferingResponseDto,
  CourseOfferingListResponseDto,
  CourseOfferingFilterDto,
  CreateCourseOfferingDto,
  UpdateCourseOfferingDto,
  ClassPeriodListResponseDto,
  LocationListResponseDto,
  ClassworkItemResponseDto,
  ClassworkTopicResponseDto,
  SectionClassworkResponseDto,
  CreateClassworkItemDto,
} from '@aibrains/shared-types'
import type {
  AdmissionBody,
  AdmissionResponse,
  AssessmentChangeResult,
  AssessmentRef,
  BulkUnfinalizeBody,
  BulkUnfinalizeResult,
  CheckSectionRequest,
  CheckSectionResponse,
  CloseSectionBody,
  CloseSectionResponse,
  CourseListFilter,
  CourseCodeAvailabilityResponse,
  CourseImpactResponse,
  CourseUsageResponse,
  CreateSectionBody,
  DuplicateCandidatesResponse,
  FamilySearchPage,
  GenericImportJob,
  GenericImportJobAck,
  GenericImportJobList,
  GenericImportResult,
  GenericStudentImportBody,
  GradeLevelRulesResponse,
  GradingPolicySchemeFields,
  HistoricalStudent,
  ImportMapping,
  ImportMappingList,
  MoveSectionStudentBody,
  MovementsResponse,
  ReEnrollStudentBody,
  RollNumberItem,
  ReopenSectionBody,
  SaveImportMappingBody,
  SectionAvailabilityQuery,
  SectionAvailabilityResponse,
  SectionBatchEnrollResponse,
  SectionEligibleStudentsResponse,
  SectionGradeMismatchReport,
  SectionIdentifierAvailabilityQuery,
  SectionIdentifierAvailabilityResponse,
  SectionImpactResponse,
  SectionMoveResponse,
  SectionRollNumbersResponse,
  SectionRosterPdfQuery,
  SectionWave1,
  SharedContact,
  SharedContactMember,
  SiblingDismissal,
  SiblingDismissalList,
  StudentListSort,
  StudentLoginBody,
  StudentLoginResult,
  StudentMergeBody,
  StudentMergeResult,
  StudentTestRecordBody,
  StudentWave1,
  TransferCertificate,
  UpdateAssessmentBody,
  UpdateCourseBody,
  UpdateSectionBody,
  ValidateCourseRequest,
  ValidateCourseResponse,
} from '../types/wave1'

// ============================================================================
// API ERROR HANDLING
// ============================================================================

/**
 * Parsed API error with actionable information
 */
export interface ParsedApiError {
  message: string
  fieldErrors?: Record<string, string>
  isRetryable: boolean
  statusCode?: number
  /** Domain error code from the envelope (`code`), when the server sent one. */
  code?: string
  /** Top-level payload keys sent with the code (`allowed`, `params`, `meta`, …). */
  payload: Record<string, unknown>
}

/**
 * Backend error response shape (Sprint Alaska ErrorResponseDto)
 *
 * errors[] → path is an array (e.g., ["guardians", 0, "phone"])
 * details.validationErrors[] → path is a dot-joined string (e.g., "guardians.0.phone")
 * errorCode → machine-readable: BAD_REQUEST, NOT_FOUND, CONFLICT, VALIDATION_ERROR, INTERNAL_SERVER_ERROR
 */
interface ApiErrorResponse {
  statusCode: number
  message: string | string[]
  error?: string
  errorCode?: string
  field?: string
  timestamp?: string
  requestId?: string
  path?: string
  errors?: Array<{ path: (string | number)[]; message: string; code?: string }>
  details?: {
    validationErrors?: Array<{ path: string; message: string; code?: string }>
  }
}

/**
 * Build a human-friendly label from a validation error path
 * e.g., ["contactInfo", "address", "zipCode"] -> "Contact Info > Address > Zip Code"
 */
function formatFieldPath(path: (string | number)[]): string {
  return path
    .filter((p) => typeof p === 'string')
    .map((p) =>
      String(p)
        .replace(/([A-Z])/g, ' $1')
        .replace(/^./, (s) => s.toUpperCase())
        .trim()
    )
    .join(' > ')
}

/**
 * Parse API errors into a standardized format
 * Handles all HTTP status codes with appropriate messages
 * Supports Sprint Alaska ErrorResponseDto with errors[] and details.validationErrors[]
 */
export function parseApiError(error: unknown): ParsedApiError {
  const { code, payload } = readApiError(error)
  return { ...parseApiErrorMessage(error), code, payload }
}

function parseApiErrorMessage(error: unknown): Omit<ParsedApiError, 'code' | 'payload'> {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status
    const data = error.response?.data as ApiErrorResponse | undefined

    // Extract message (could be string or array)
    const getMessage = (msg: string | string[] | undefined): string => {
      if (Array.isArray(msg)) return msg[0] || 'Validation error'
      return msg || 'An error occurred'
    }

    // 400 - Bad Request / Validation error
    if (status === 400) {
      const fieldErrors: Record<string, string> = {}

      // Parse errors[] array (path is an array of segments)
      if (data?.errors && Array.isArray(data.errors)) {
        for (const err of data.errors) {
          const key = Array.isArray(err.path) ? err.path.join('.') : String(err.path)
          fieldErrors[key] = err.message
        }
      }
      // Fallback: parse details.validationErrors[] (path is a dot-joined string)
      else if (data?.details?.validationErrors && Array.isArray(data.details.validationErrors)) {
        for (const err of data.details.validationErrors) {
          fieldErrors[err.path] = err.message
        }
      }
      // Legacy: single field error
      else if (data?.field) {
        fieldErrors[data.field] = getMessage(data.message)
      }

      // Build user-friendly summary
      const errorCount = Object.keys(fieldErrors).length
      let message: string
      if (errorCount > 0) {
        const summaryParts = Object.entries(fieldErrors)
          .slice(0, 3)
          .map(([key, msg]) => {
            const pathParts = key.split('.')
            const label = formatFieldPath(pathParts.map((p) => (isNaN(Number(p)) ? p : Number(p))))
            return `${label}: ${msg}`
          })
        message = summaryParts.join('; ')
        if (errorCount > 3) message += ` (+${errorCount - 3} more)`
      } else {
        message = getMessage(data?.message)
      }

      return {
        message,
        fieldErrors: errorCount > 0 ? fieldErrors : undefined,
        isRetryable: false,
        statusCode: 400,
      }
    }

    // 403 - Forbidden (ABAC permission denied or API Gateway auth issue)
    if (status === 403) {
      return {
        message: 'You do not have permission to perform this action. This feature may not be available yet.',
        isRetryable: false,
        statusCode: 403,
      }
    }

    // 404 - Not Found (stale data or referenced entity missing)
    if (status === 404) {
      return {
        message: data?.message
          ? getMessage(data.message)
          : 'The requested record was not found. It may have been removed.',
        isRetryable: false,
        statusCode: 404,
      }
    }

    // 409 - Conflict (duplicate enrollment, student already enrolled)
    if (status === 409) {
      return {
        message: data?.message
          ? getMessage(data.message)
          : 'A record with this identifier already exists.',
        isRetryable: false,
        statusCode: 409,
      }
    }

    // 429 - Too Many Requests (rate limit)
    if (status === 429) {
      return {
        message: 'Too many requests. Please wait a moment and try again.',
        isRetryable: true,
        statusCode: 429,
      }
    }

    // 5xx - Server errors
    if (status && status >= 500) {
      return {
        message: 'Something went wrong on our end. Please try again.',
        isRetryable: true,
        statusCode: status,
      }
    }

    // Network timeout
    if (error.code === 'ECONNABORTED') {
      return {
        message: 'Request timed out. Please check your connection.',
        isRetryable: true,
      }
    }

    // No response (network error)
    if (!error.response) {
      return {
        message: 'Unable to connect. Please check your internet connection.',
        isRetryable: true,
      }
    }

    // Generic axios error
    return {
      message: getMessage(data?.message) || error.message || 'An error occurred',
      isRetryable: false,
      statusCode: status,
    }
  }

  // Non-axios error
  if (error instanceof Error) {
    return {
      message: error.message,
      isRetryable: false,
    }
  }

  return {
    message: 'An unexpected error occurred',
    isRetryable: false,
  }
}

// ============================================================================
// PAGINATION QUERY TYPE
// ============================================================================

export interface PaginationQuery {
  limit?: number
  cursor?: string
}

// ============================================================================
// DASHBOARD OVERVIEW (Unified endpoint)
// ============================================================================

export interface DashboardEnrollmentSummary {
  totalEnrolled: number
  byGradeLevel: Record<string, number>
  byStatus: Record<string, number>
  recentEnrollments: number
  recentWithdrawals: number
}

export interface DashboardAttendanceSummary {
  date: string
  totalStudents: number
  totalRecorded: number
  present: number
  absent: number
  late: number
  excused: number
  halfDay: number
  remote: number
  attendanceRate: number
}

export interface DashboardOverviewResponse {
  schoolId: string
  academicYearId: string
  date: string
  enrollment: DashboardEnrollmentSummary
  activeSectionsCount: number
  attendance: DashboardAttendanceSummary | null
  _cached: boolean
}

/**
 * Get unified dashboard overview (enrollment + sections + attendance)
 * GET /academics/dashboard/overview
 */
export async function getDashboardOverview(
  schoolId: string,
  academicYearId: string,
  date: string,
): Promise<DashboardOverviewResponse> {
  if (DEBUG) console.debug('[Academics Service] getDashboardOverview', { schoolId, academicYearId, date })
  return apiGet<DashboardOverviewResponse>('/academics/dashboard/overview', {
    schoolId, academicYearId, date,
  })
}

// ============================================================================
// STUDENT CRUD OPERATIONS
// ============================================================================

/** What the students list asks the server to add to each row (`?include=`), and the window its rate covers. */
export interface StudentListView {
  include?: StudentListInclude[]
  academicYearId?: string
  termId?: string
}

/**
 * edforge#1770, sent only behind acadPhoneReads: `status` and `sectionId` take comma-separated
 * values (any of); `absentToday` and `backToday` read today's register (nothing before it is taken).
 */
export interface StudentPhoneReadFilters {
  statuses?: readonly string[]
  sectionIds?: readonly string[]
  absentToday?: boolean
  backToday?: boolean
}

/**
 * List students with optional filters and pagination
 * GET /academics/students
 */
export async function getStudents(
  params: StudentFilterDto & StudentPhoneReadFilters & PaginationQuery & StudentListView & { total?: boolean; sort?: StudentListSort },
  signal?: AbortSignal,
): Promise<StudentListResponseDto> {
  if (DEBUG) console.debug('[Academics Service] getStudents', {
    schoolId: params.schoolId,
    gradeLevel: params.gradeLevel,
    hasSearch: !!params.searchTerm,
  })
  // Build query params, filtering out undefined values
  const queryParams: Record<string, unknown> = {}

  if (params.schoolId) queryParams.schoolId = params.schoolId
  if (params.gradeLevel) queryParams.gradeLevel = params.gradeLevel
  if (params.statuses?.length) queryParams.status = params.statuses.join(',')
  else if (params.status) queryParams.status = params.status
  if (params.sectionIds?.length) queryParams.sectionId = params.sectionIds.join(',')
  if (params.absentToday) queryParams.absentToday = true
  if (params.backToday) queryParams.backToday = true
  if (params.searchTerm) queryParams.search = params.searchTerm
  if (params.hasIEP !== undefined) queryParams.hasIEP = params.hasIEP
  if (params.has504Plan !== undefined) queryParams.has504Plan = params.has504Plan
  if (params.limit) queryParams.limit = params.limit
  if (params.cursor) queryParams.cursor = params.cursor
  if (params.total) queryParams.total = true
  if (params.sort) queryParams.sort = params.sort
  // A1 (edforge#1615): the rows carry their classrooms and attendance rate, so the
  // list needs no roster or trend reads; `termId` makes the rate term-to-date.
  if (params.include?.length) queryParams.include = params.include.join(',')
  if (params.academicYearId) queryParams.academicYearId = params.academicYearId
  if (params.termId) queryParams.termId = params.termId

  // NET-5 (#752): React Query's signal, so leaving the page cancels the read.
  if (signal) return apiGet<StudentListResponseDto>('/academics/students', queryParams, { signal })
  return apiGet<StudentListResponseDto>('/academics/students', queryParams)
}

/**
 * Get student by ID
 * GET /academics/students/:id?schoolId=
 */
export async function getStudent(studentId: string, schoolId?: string): Promise<StudentResponseDto> {
  const params: Record<string, unknown> = {}
  if (schoolId) params.schoolId = schoolId
  return apiGet<StudentResponseDto>(`/academics/students/${studentId}`, params)
}

/**
 * The student as this school sees them: the full record, or, for a school the
 * student left, the historical view with their enrollments there.
 * GET /academics/students/:id?schoolId=
 */
export async function getStudentAtSchool(studentId: string, schoolId: string): Promise<StudentWave1 | HistoricalStudent> {
  return apiGet<StudentWave1 | HistoricalStudent>(`/academics/students/${studentId}`, { schoolId })
}

/**
 * Get student profile (extended with enrollment history, attendance, classrooms)
 *
 * GET /academics/students/:id/profile
 */
export async function getStudentProfile(studentId: string, schoolId?: string): Promise<StudentProfileResponseDto> {
  const params: Record<string, unknown> = {}
  if (schoolId) params.schoolId = schoolId
  return apiGet<StudentProfileResponseDto>(`/academics/students/${studentId}/profile`, params)
}

/**
 * Update student
 * PATCH /academics/students/:id?schoolId=
 */
export async function updateStudent(
  studentId: string,
  data: UpdateStudentDto,
  schoolId?: string,
): Promise<StudentResponseDto> {
  const url = schoolId
    ? `/academics/students/${studentId}?schoolId=${schoolId}`
    : `/academics/students/${studentId}`
  return apiPatch<StudentResponseDto>(url, data)
}

/**
 * Payload for PATCH /academics/students/:id/descriptors. All 8 fields are
 * optional; only those present in the request are updated. Backend validates
 * via `studentDescriptorPatchSchema` from `@aibrains/shared-types` (Sprint 3).
 */
export interface StudentDescriptorPatchInput {
  sexDescriptor?: string
  languageDescriptor?: string
  motherTongueDescriptor?: string
  disabilities?: Array<{ descriptor: string; notes?: string }>
  ethnicityDescriptor?: string
  isTransferred?: boolean
  belowPovertyLine?: boolean
  scholarshipCategory?: string
}

/**
 * Update student Ed-Fi descriptor fields (Sprint 3 S3.7).
 * PATCH /academics/students/:id/descriptors
 *
 * The backend emits a `student.descriptor.edited` audit event on every
 * successful call. Notes inside `disabilities[]` are stripped before the
 * audit event is emitted (privacy guard — verified in the Sprint 3 DDB
 * verifier smoke).
 */
export async function updateStudentDescriptors(
  studentId: string,
  data: StudentDescriptorPatchInput,
): Promise<StudentResponseDto> {
  return apiPatch<StudentResponseDto>(`/academics/students/${studentId}/descriptors`, data)
}

/**
 * Create a new student
 * POST /academics/students
 */
export async function createStudent(
  data: CreateStudentDto
): Promise<StudentResponseDto> {
  return apiPost<StudentResponseDto>('/academics/students', data)
}

/**
 * Delete student
 * DELETE /academics/students/:id?schoolId=
 */
export async function deleteStudent(studentId: string, schoolId?: string): Promise<void> {
  const url = schoolId
    ? `/academics/students/${studentId}?schoolId=${schoolId}`
    : `/academics/students/${studentId}`
  return apiDelete(url)
}

// ============================================================================
// STUDENT DE-DUPLICATION (Sprint 4)
// ============================================================================

export interface DuplicateMatch {
  studentId: string
  firstName: string
  lastName: string
  dateOfBirth: string
  currentGradeLevel?: string
  status?: string
  confidence: 'high' | 'medium' | 'low'
  matchReasons: string[]
}

export interface DuplicateCheckResult {
  hasDuplicates: boolean
  matches: DuplicateMatch[]
}

export interface DuplicateCheckParams {
  firstName: string
  lastName: string
  dateOfBirth: string
  schoolId: string
}

/**
 * Check for potential duplicate students (detailed, POST)
 * POST /academics/students/check-duplicate
 */
export async function checkDuplicateStudents(
  data: DuplicateCheckParams
): Promise<DuplicateCheckResult> {
  return apiPost<DuplicateCheckResult>('/academics/students/check-duplicate', data)
}

/**
 * Groups of the school's records that may be the same child, each matching pair with its reasons.
 * GET /academics/students/duplicate-candidates?schoolId&limit&cursor
 */
export async function getDuplicateCandidates(schoolId: string, cursor?: string): Promise<DuplicateCandidatesResponse> {
  return apiGet<DuplicateCandidatesResponse>('/academics/students/duplicate-candidates', { schoolId, limit: 50, ...(cursor && { cursor }) })
}

/**
 * Merge `duplicateStudentId` into `survivorStudentId`. A dry run reports what would move and is always allowed;
 * the merge itself answers 409 STUDENT_MERGE_DISABLED while `acadStudentMerge` is off.
 * POST /academics/students/:survivorId/merge
 */
export async function mergeStudents(survivorStudentId: string, body: StudentMergeBody): Promise<StudentMergeResult> {
  return apiPost<StudentMergeResult>(`/academics/students/${survivorStudentId}/merge`, body)
}

/**
 * Mark or unmark a test record. Marking answers 409 TEST_RECORDS_DISABLED while `acadTestRecords` is off;
 * unmarking is always allowed.
 * PUT /academics/students/:id/test-record
 */
export async function setStudentTestRecord(studentId: string, body: StudentTestRecordBody): Promise<StudentWave1> {
  return apiPut<StudentWave1>(`/academics/students/${studentId}/test-record`, body)
}

// ============================================================================
// GENERIC STUDENT IMPORT (template and other files)
// POST /academics/students/import classifies every row the same way for the
// dry run, the import and the background job.
// ============================================================================

type ImportRows = Omit<GenericStudentImportBody, 'dryRun' | 'background'>

/** Every row's outcome, nothing written (up to 1000 rows). */
export async function previewStudentImport(body: ImportRows): Promise<GenericImportResult> {
  return apiPost<GenericImportResult>('/academics/students/import', { ...body, dryRun: true })
}

/** Import at once (up to 200 rows, no enrollment). */
export async function importStudents(body: Omit<ImportRows, 'enrollInAcademicYearId'>): Promise<GenericImportResult> {
  return apiPost<GenericImportResult>('/academics/students/import', body)
}

/** Queue the import as a background job (up to 1000 rows, optionally enrolling); 202 with the job id. */
export async function startStudentImport(body: ImportRows): Promise<GenericImportJobAck> {
  return apiPost<GenericImportJobAck>('/academics/students/import', { ...body, background: true })
}

/** The school's generic import jobs, newest first. GET /academics/students/import/jobs */
export async function getStudentImportJobs(schoolId: string, limit: number): Promise<GenericImportJobList> {
  return apiGet<GenericImportJobList>('/academics/students/import/jobs', { schoolId, limit })
}

/** One job, with every row's outcome once it ends. GET /academics/students/import/jobs/:jobId */
export async function getStudentImportJob(jobId: string, schoolId: string): Promise<GenericImportJob> {
  return apiGet<GenericImportJob>(`/academics/students/import/jobs/${jobId}`, { schoolId })
}

/** GET /academics/schools/:schoolId/import-mappings */
export async function getImportMappings(schoolId: string): Promise<ImportMappingList> {
  return apiGet<ImportMappingList>(`/academics/schools/${schoolId}/import-mappings`)
}

/** Replaces the source's saved mapping. PUT /academics/schools/:schoolId/import-mappings/:source */
export async function saveImportMapping(schoolId: string, source: string, body: SaveImportMappingBody): Promise<ImportMapping> {
  return apiPut<ImportMapping>(`/academics/schools/${schoolId}/import-mappings/${source}`, body)
}

// ============================================================================
// IEMIS BULK IMPORT (PABSON — Nepal government EMIS export)
// Phase 3.1 / Saraswati pilot. Paired with backend endpoint
// `POST /academics/students/import/iemis` (students.controller.ts#importStudentsIemis)
// ============================================================================

import type {
  IemisImportRequest,
  IemisImportResult,
  IemisImportAsyncAck,
  IemisImportJob,
} from '../components/students/iemis/iemis-import.types'

/**
 * Dry-run preview of the IEMIS import. Synchronous. Backend short-circuits
 * before Phase 3 (no DDB writes) so this returns in well under 30s for the
 * 779-row case. Default 30s timeout is fine; we keep the explicit 60s here
 * as a safety net for slow STS warm-ups.
 */
export async function previewIemisImport(
  data: Omit<IemisImportRequest, 'dryRun' | 'enrollInAcademicYearId'>,
): Promise<IemisImportResult> {
  const response = await api.post<IemisImportResult>(
    '/academics/students/import/iemis',
    { ...data, dryRun: true },
    { timeout: 60_000 },
  )
  return response.data
}

/**
 * Real (non-dryRun) import. Backend returns 202 + jobId immediately and
 * runs the work asynchronously. Caller polls `getIemisImportJob(jobId)`
 * until the job's status is `succeeded` or `failed`.
 *
 * Solves the API Gateway 29s integration timeout that previously dropped
 * the response on >500-row imports while the backend silently kept
 * committing rows.
 */
export async function startIemisImport(
  data: Omit<IemisImportRequest, 'dryRun'>,
): Promise<IemisImportAsyncAck> {
  const response = await api.post<IemisImportAsyncAck>(
    '/academics/students/import/iemis',
    { ...data, dryRun: false },
    { timeout: 30_000 },
  )
  return response.data
}

/**
 * Poll the status of an in-flight or completed IEMIS import job.
 *
 * Returns the full record. Frontend should call this every 2s while
 * `status` is `queued` or `running`, and stop on `succeeded` / `failed`.
 */
export async function getIemisImportJob(jobId: string): Promise<IemisImportJob> {
  return apiGet<IemisImportJob>(`/academics/students/import/iemis/jobs/${jobId}`)
}

/**
 * @deprecated Use `previewIemisImport` (dryRun) or `startIemisImport` (commit)
 * directly. Kept temporarily to avoid breaking callers during the C4 rollout.
 */
export async function importStudentsIemis(
  data: IemisImportRequest,
): Promise<IemisImportResult> {
  const response = await api.post<IemisImportResult>(
    '/academics/students/import/iemis',
    data,
    { timeout: 120_000 },
  )
  return response.data
}

// ============================================================================
// ENROLLMENT OPERATIONS
// ============================================================================

/**
 * Create a new enrollment
 * POST /academics/enrollments
 */
export async function createEnrollment(
  data: CreateEnrollmentDto
): Promise<EnrollmentResponseDto> {
  if (DEBUG) console.debug('[Academics Service] createEnrollment', {
    schoolId: (data as any).schoolId,
    yearId: (data as any).academicYearId,
  })
  return apiPost<EnrollmentResponseDto>('/academics/enrollments', data)
}

/**
 * Admit a student: the new student (or a returning one), the year's enrollment and the family, in one transaction.
 * POST /academics/schools/:schoolId/years/:yearId/admissions
 */
export async function admitStudent(schoolId: string, yearId: string, body: AdmissionBody): Promise<AdmissionResponse> {
  return apiPost<AdmissionResponse>(`/academics/schools/${schoolId}/years/${yearId}/admissions`, body)
}

/**
 * Re-enroll a student who left, on the same record: a new enrollment for the year.
 * POST /academics/schools/:schoolId/years/:yearId/students/:studentId/re-enroll
 */
export async function reEnrollStudent(schoolId: string, yearId: string, studentId: string, body: ReEnrollStudentBody): Promise<EnrollmentResponseDto> {
  return apiPost<EnrollmentResponseDto>(`/academics/schools/${schoolId}/years/${yearId}/students/${studentId}/re-enroll`, body)
}

/**
 * Who joined and who left the school between two dates (inclusive, at most 400 days), oldest first.
 * GET /academics/schools/:schoolId/movements?from&to&limit&cursor
 */
export async function getMovements(schoolId: string, query: { from: string; to: string; cursor?: string }): Promise<MovementsResponse> {
  return apiGet<MovementsResponse>(`/academics/schools/${schoolId}/movements`, { from: query.from, to: query.to, limit: 200, ...(query.cursor && { cursor: query.cursor }) })
}

// ============================================================================
// COURSE CRUD OPERATIONS
// ============================================================================

/**
 * List courses with optional filters and pagination
 * GET /academics/courses
 */
export async function getCourses(
  params: CourseListFilter & PaginationQuery
): Promise<CourseListResponseDto> {
  const queryParams: Record<string, unknown> = {}

  if (params.schoolId) queryParams.schoolId = params.schoolId
  if (params.subjectArea) queryParams.subjectArea = params.subjectArea
  if (params.courseType) queryParams.courseType = params.courseType
  if (params.creditType) queryParams.creditType = params.creditType
  if (params.gradeLevel) queryParams.gradeLevel = params.gradeLevel
  if (params.departmentId) queryParams.departmentId = params.departmentId
  if (params.academicYearId) queryParams.academicYearId = params.academicYearId
  if (params.isActive !== undefined) queryParams.isActive = params.isActive
  if (params.searchTerm) queryParams.search = params.searchTerm
  if (params.archived) queryParams.archived = params.archived
  if (params.limit) queryParams.limit = params.limit
  if (params.cursor) queryParams.cursor = params.cursor

  return apiGet<CourseListResponseDto>('/academics/courses', queryParams)
}

/**
 * Fetch every course matching `params` by walking the cursor across all pages.
 * Used by the catalog CSV export so the file reflects the full filtered set,
 * not just the loaded page. Iteration is capped defensively.
 */
export async function getAllCourses(
  params: CourseFilterDto
): Promise<CourseResponseDto[]> {
  const all: CourseResponseDto[] = []
  let cursor: string | undefined
  for (let i = 0; i < 50; i++) {
    const page = await getCourses({ ...params, limit: 200, cursor })
    all.push(...page.items)
    cursor = page.hasMore ? page.lastEvaluatedKey : undefined
    if (!cursor) break
  }
  return all
}

/**
 * Get course by ID
 * GET /academics/courses/:id?schoolId=
 */
export async function getCourse(
  courseId: string,
  schoolId: string
): Promise<CourseResponseDto> {
  return apiGet<CourseResponseDto>(`/academics/courses/${courseId}`, { schoolId })
}

/**
 * Create a new course
 * POST /academics/courses
 */
export async function createCourse(
  data: CreateCourseDto
): Promise<CourseResponseDto> {
  return apiPost<CourseResponseDto>('/academics/courses', data)
}

/**
 * Update course
 * PATCH /academics/courses/:id?schoolId=
 */
export async function updateCourse(
  courseId: string,
  schoolId: string,
  data: UpdateCourseBody
): Promise<CourseResponseDto> {
  return apiPatch<CourseResponseDto>(`/academics/courses/${courseId}?schoolId=${schoolId}`, data)
}

/**
 * Delete (deactivate) course
 * DELETE /academics/courses/:id?schoolId=
 */
export async function deleteCourse(
  courseId: string,
  schoolId: string
): Promise<void> {
  return apiDelete(`/academics/courses/${courseId}?schoolId=${schoolId}`)
}

// ============================================================================
// COURSE RULES, IMPACT AND USAGE
// ============================================================================

/**
 * Dry run of a create or an edit: every course rule, errors and warnings, nothing written.
 * POST /academics/courses/validate
 */
export async function validateCourse(body: ValidateCourseRequest): Promise<ValidateCourseResponse> {
  return apiPost<ValidateCourseResponse>('/academics/courses/validate', body)
}

/**
 * Whether a course code is free in the school, with a free suggestion when it isn't.
 * GET /academics/courses/code-availability?schoolId=&code=
 */
export async function getCourseCodeAvailability(schoolId: string, code: string): Promise<CourseCodeAvailabilityResponse> {
  return apiGet<CourseCodeAvailabilityResponse>('/academics/courses/code-availability', { schoolId, code })
}

/**
 * What a change to the course touches: active classrooms (by grade), exams, timetable slots.
 * GET /academics/courses/:id/impact?schoolId=
 */
export async function getCourseImpact(courseId: string, schoolId: string): Promise<CourseImpactResponse> {
  return apiGet<CourseImpactResponse>(`/academics/courses/${courseId}/impact`, { schoolId })
}

/**
 * Per course for one year: offerings, active classrooms, teachers and enrolled students.
 * GET /academics/courses/usage?schoolId=&academicYearId=
 */
export async function getCourseUsage(schoolId: string, academicYearId: string): Promise<CourseUsageResponse> {
  return apiGet<CourseUsageResponse>('/academics/courses/usage', { schoolId, academicYearId })
}

/**
 * The archetype's curriculum bands for the school: compulsory subjects, optional groups, streams.
 * GET /academics/grade-level-rules?schoolId=
 */
export async function getGradeLevelRules(schoolId: string): Promise<GradeLevelRulesResponse> {
  return apiGet<GradeLevelRulesResponse>('/academics/grade-level-rules', { schoolId })
}

// ============================================================================
// SECTION CRUD OPERATIONS
// ============================================================================

/**
 * List sections with optional filters and pagination
 * GET /academics/sections
 */
export async function getSections(
  params: SectionFilterDto & PaginationQuery
): Promise<SectionListResponseDto> {
  const queryParams: Record<string, unknown> = {}

  if (params.schoolId) queryParams.schoolId = params.schoolId
  if (params.courseId) queryParams.courseId = params.courseId
  if (params.academicYearId) queryParams.academicYearId = params.academicYearId
  if (params.termId) queryParams.termId = params.termId
  if (params.teacherId) queryParams.teacherId = params.teacherId
  if (params.isActive !== undefined) queryParams.isActive = params.isActive
  if (params.searchTerm) queryParams.search = params.searchTerm
  if (params.limit) queryParams.limit = params.limit
  if (params.cursor) queryParams.cursor = params.cursor

  return apiGet<SectionListResponseDto>('/academics/sections', queryParams)
}

/**
 * Get section by ID
 * GET /academics/sections/:id?schoolId=
 */
export async function getSection(
  sectionId: string,
  schoolId: string
): Promise<SectionWave1> {
  return apiGet<SectionWave1>(`/academics/sections/${sectionId}`, { schoolId })
}

/**
 * Create a new section
 * POST /academics/sections
 */
export async function createSection(
  data: CreateSectionBody
): Promise<SectionResponseDto> {
  return apiPost<SectionResponseDto>('/academics/sections', data)
}

export interface BulkSectionsBody {
  schoolId: string
  academicYearId: string
  gradeLevel: string
  /** 1 to 26: creates A, B, C...; re-runs skip letters that exist. */
  count: number
  courseId?: string
  primaryTeacherId?: string
  maxEnrollment?: number
}

export interface BulkSectionsResult {
  courseId: string
  gradeLevel: string
  created: Array<{ sectionId: string; sectionNumber: string }>
  existing: Array<{ sectionId: string; sectionNumber: string }>
}

/**
 * Create a grade's sections in one call. POST /academics/sections?mode=bulk-by-grade
 * (edforge#1770, behind acadSectionsSetup). 409 BULK_SECTIONS_COURSE_AMBIGUOUS asks for `courseId`.
 */
export async function createSectionsByGrade(data: BulkSectionsBody): Promise<BulkSectionsResult> {
  return apiPost<BulkSectionsResult>('/academics/sections?mode=bulk-by-grade', data)
}

/**
 * Update section
 * PATCH /academics/sections/:id?schoolId=
 */
export async function updateSection(
  sectionId: string,
  schoolId: string,
  data: UpdateSectionBody
): Promise<SectionResponseDto> {
  return apiPatch<SectionResponseDto>(
    `/academics/sections/${sectionId}?schoolId=${schoolId}`,
    data
  )
}

/**
 * Delete (deactivate) section
 * DELETE /academics/sections/:id?schoolId=
 */
export async function deleteSection(
  sectionId: string,
  schoolId: string
): Promise<void> {
  return apiDelete(`/academics/sections/${sectionId}?schoolId=${schoolId}`)
}

/**
 * Close a classroom: move the listed students, end the rest, mark it closed.
 * A close that stopped part-way is finished by sending it again.
 * POST /academics/sections/:id/close?schoolId=
 */
export async function closeSection(sectionId: string, schoolId: string, body: CloseSectionBody): Promise<CloseSectionResponse> {
  return apiPost<CloseSectionResponse>(`/academics/sections/${sectionId}/close?schoolId=${schoolId}`, body)
}

/**
 * Reopen a closed classroom; memberships ended by the close stay ended.
 * POST /academics/sections/:id/reopen?schoolId=
 */
export async function reopenSection(sectionId: string, schoolId: string, body: ReopenSectionBody = {}): Promise<SectionWave1> {
  return apiPost<SectionWave1>(`/academics/sections/${sectionId}/reopen?schoolId=${schoolId}`, body)
}

// ============================================================================
// SECTION ROSTER OPERATIONS
// ============================================================================

/**
 * Get section roster (enrolled students)
 * GET /academics/sections/:id/students?schoolId=&date=
 *
 * With `date`, the classroom as of that day: students withdrawn later are on
 * it, students who joined later are not.
 */
export async function getSectionRoster(
  sectionId: string,
  schoolId: string,
  date?: string
): Promise<SectionRosterResponseDto> {
  return apiGet<SectionRosterResponseDto>(
    `/academics/sections/${sectionId}/students`,
    date ? { schoolId, date } : { schoolId }
  )
}

/**
 * Enroll a student in a section
 * POST /academics/sections/:id/students?schoolId=
 */
export async function enrollStudentInSection(
  sectionId: string,
  schoolId: string,
  studentId: string
): Promise<void> {
  return apiPost(`/academics/sections/${sectionId}/students?schoolId=${schoolId}`, {
    studentId,
  })
}

/**
 * Remove a student from a section
 * DELETE /academics/sections/:id/students/:studentId?schoolId=
 */
export async function removeStudentFromSection(
  sectionId: string,
  schoolId: string,
  studentId: string,
  drop?: { reason?: string; endDate?: string },
): Promise<void> {
  return apiDelete(
    `/academics/sections/${sectionId}/students/${studentId}?schoolId=${schoolId}`,
    drop,
  )
}

/**
 * The classrooms a student is in for one academic year. The year is required:
 * the server matches enrollments by a key that starts with it.
 */
export async function getStudentSections(
  studentId: string,
  schoolId: string,
  academicYearId: string
): Promise<StudentSectionResponseDto[]> {
  return apiGet<StudentSectionResponseDto[]>(`/academics/students/${studentId}/sections`, { schoolId, academicYearId })
}

// ============================================================================
// SECTION RULES, ROSTER CHANGES AND THE CLASS LIST
// ============================================================================

/**
 * Dry run of a create or an edit: every classroom rule, errors and warnings, nothing written.
 * POST /academics/sections/check
 */
export async function checkSection(body: CheckSectionRequest): Promise<CheckSectionResponse> {
  return apiPost<CheckSectionResponse>('/academics/sections/check', body)
}

/**
 * Whether an identifier is free for a course this year, and the next free one.
 * GET /academics/sections/identifier-availability?schoolId&courseId&academicYearId&identifier&excludeSectionId
 */
export async function getSectionIdentifierAvailability(
  query: SectionIdentifierAvailabilityQuery,
): Promise<SectionIdentifierAvailabilityResponse> {
  return apiGet<SectionIdentifierAvailabilityResponse>('/academics/sections/identifier-availability', { ...query })
}

/**
 * Busy and free periods across the school week for chosen staff and a room.
 * GET /academics/sections/availability?schoolId&academicYearId&termId&staffIds=a,b&locationId&excludeSectionId
 */
export async function getSectionAvailability(query: SectionAvailabilityQuery): Promise<SectionAvailabilityResponse> {
  const { staffIds, ...rest } = query
  return apiGet<SectionAvailabilityResponse>('/academics/sections/availability', {
    ...rest,
    staffIds: staffIds?.length ? staffIds.join(',') : undefined,
  })
}

/**
 * Students, attendance days, marks and classwork that belong to a classroom. Slow: load it on demand.
 * GET /academics/sections/:id/impact?schoolId=
 */
export async function getSectionImpact(sectionId: string, schoolId: string): Promise<SectionImpactResponse> {
  return apiGet<SectionImpactResponse>(`/academics/sections/${sectionId}/impact`, { schoolId })
}

/**
 * The year's students in the course's grades who are not in the classroom, each with why they can't join.
 * GET /academics/sections/:id/eligible-students?schoolId=
 */
export async function getSectionEligibleStudents(sectionId: string, schoolId: string): Promise<SectionEligibleStudentsResponse> {
  return apiGet<SectionEligibleStudentsResponse>(`/academics/sections/${sectionId}/eligible-students`, { schoolId })
}

/**
 * Enroll up to 100 students; each is enrolled or refused with its own code.
 * POST /academics/sections/:id/students/batch?schoolId=
 */
export async function enrollStudentsInSection(
  sectionId: string,
  schoolId: string,
  studentIds: string[],
): Promise<SectionBatchEnrollResponse> {
  return apiPost<SectionBatchEnrollResponse>(`/academics/sections/${sectionId}/students/batch?schoolId=${schoolId}`, { studentIds })
}

/**
 * Move a student to another classroom of the same course and year, in one transaction.
 * POST /academics/sections/:fromSectionId/students/:studentId/move?schoolId=
 */
export async function moveSectionStudent(
  fromSectionId: string,
  studentId: string,
  schoolId: string,
  body: MoveSectionStudentBody,
): Promise<SectionMoveResponse> {
  return apiPost<SectionMoveResponse>(
    `/academics/sections/${fromSectionId}/students/${studentId}/move?schoolId=${schoolId}`,
    body,
  )
}

/**
 * Set or clear roll numbers in one classroom, at most SECTION_ROLL_NUMBERS_MAX_ITEMS a request.
 * Answers 409 ROLL_NUMBERS_DISABLED while `acadRollNumbers` is off.
 * PUT /academics/sections/:id/roll-numbers?schoolId=
 */
export async function setSectionRollNumbers(sectionId: string, schoolId: string, items: RollNumberItem[]): Promise<SectionRollNumbersResponse> {
  return apiPut<SectionRollNumbersResponse>(`/academics/sections/${sectionId}/roll-numbers?schoolId=${schoolId}`, { items })
}

/**
 * Students in classrooms whose course does not include their grade, per classroom.
 * GET /academics/sections/grade-mismatches?schoolId&academicYearId
 */
export async function getSectionGradeMismatches(schoolId: string, academicYearId?: string): Promise<SectionGradeMismatchReport> {
  return apiGet<SectionGradeMismatchReport>('/academics/sections/grade-mismatches', { schoolId, academicYearId })
}

/**
 * The class list as a PDF on the school letterhead.
 * GET /academics/sections/:id/roster.pdf?schoolId&include&order&students&printedOn
 *
 * `Accept: application/pdf` is required, not cosmetic: API Gateway decodes a
 * Lambda proxy's base64 body only for a binary media type the request accepts.
 */
export async function getSectionRosterPdf(sectionId: string, schoolId: string, query: SectionRosterPdfQuery): Promise<Blob> {
  try {
    const response = await api.get<Blob>(`/academics/sections/${sectionId}/roster.pdf`, {
      params: {
        schoolId,
        include: query.include?.length ? query.include.join(',') : undefined,
        order: query.order,
        students: query.students?.length ? query.students.join(',') : undefined,
        printedOn: query.printedOn,
      },
      responseType: 'blob',
      headers: { Accept: 'application/pdf' },
    })
    return response.data
  } catch (err) {
    throw await withJsonErrorBody(err)
  }
}

/** A refused blob request carries its error envelope as a Blob; read it back so `readApiError` sees the code. */
async function withJsonErrorBody(err: unknown): Promise<unknown> {
  const response = (err as { response?: { data?: unknown } })?.response
  if (!response || !(response.data instanceof Blob)) return err
  try {
    response.data = JSON.parse(await response.data.text())
  } catch {
    // Not JSON: keep the transport error as it is.
  }
  return err
}

// ============================================================================
// ATTENDANCE OPERATIONS
// ============================================================================

/**
 * Attendance types used by the service layer.
 * These match the backend API contract from FRONTEND_API_STATUS_RESPONSE.md.
 */
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused' | 'half_day' | 'early_departure' | 'remote'

export interface AttendanceRecord {
  studentId: string
  studentName?: string
  studentNumber?: string
  date: string
  status: AttendanceStatus
  notes?: string
  sectionId?: string
  legacyConflict?: 'DIRECT_WITH_SECTIONS'
  version?: number
  createdAt?: string
  updatedAt?: string
}

export interface BulkAttendanceResponse {
  success: boolean
  date: string
  schoolId: string
  totalProcessed: number
  recordsCreated: number
  recordsUpdated: number
  errors: Array<{ studentId: string; error: string }>
}

export interface DailyAttendanceSummary {
  date: string
  schoolId: string
  totalStudents: number
  totalRecorded?: number
  present: number
  absent: number
  late: number
  excused: number
  halfDay: number
  remote?: number
  attendanceRate: number
  /** edforge#1769, absent on older servers. */
  expectedStudents?: number
  recordedStudents?: number
  expectedRate?: number | null
  markedRate?: number | null
  dayState?: 'recorded' | 'unmarked' | 'unavailable'
  byGradeLevel?: Record<string, {
    total: number
    present: number
    absent: number
    rate: number
    /** Students of the grade with a mark for the day; 0 means the grade has no marks yet. Absent on older servers. */
    recordedCount?: number
  }>
}

/** `attendanceRate` is null when no day in the range has a mark. */
export type StudentAttendanceSummary = StudentAttendanceSummaryDto

/**
 * #1628 R4B-4: the past school days (the school's `attendanceBacklogDays`)
 * with the classrooms that owed attendance and have none.
 * GET /academics/attendance/summary?schoolId=&view=backlog
 * A 503 ATTENDANCE_BACKLOG_UNAVAILABLE means the window could not be read.
 */
export async function getAttendanceBacklog(schoolId: string, signal?: AbortSignal): Promise<AttendanceBacklogResponseDto> {
  return apiGet<AttendanceBacklogResponseDto>('/academics/attendance/summary', { schoolId, view: 'backlog' }, { signal })
}

/**
 * Get daily attendance summary for a school
 * GET /academics/attendance/summary?schoolId=&date=
 */
export async function getAttendanceSummary(
  schoolId: string,
  date: string,
  academicYearId?: string
): Promise<DailyAttendanceSummary> {
  const params: Record<string, string> = { schoolId, date }
  if (academicYearId) params.academicYearId = academicYearId
  return apiGet<DailyAttendanceSummary>('/academics/attendance/summary', params)
}

/**
 * Get student attendance history
 * GET /academics/attendance/student/:id?schoolId=&startDate=&endDate=
 */
export async function getStudentAttendance(
  studentId: string,
  params?: { schoolId?: string; startDate?: string; endDate?: string }
): Promise<AttendanceRecord[]> {
  const queryParams: Record<string, unknown> = {}
  if (params?.schoolId) queryParams.schoolId = params.schoolId
  if (params?.startDate) queryParams.startDate = params.startDate
  if (params?.endDate) queryParams.endDate = params.endDate
  return apiGet<AttendanceRecord[]>(`/academics/attendance/student/${studentId}`, queryParams)
}

export interface AttendanceRange {
  academicYearId?: string
  startDate?: string
  endDate?: string
}

/**
 * Get student attendance summary (rate + counts), all time unless a range is given.
 * GET /academics/attendance/student/:id/summary?schoolId=&academicYearId=&startDate=&endDate=
 */
export async function getStudentAttendanceSummary(
  studentId: string,
  schoolId?: string,
  range: AttendanceRange = {},
): Promise<StudentAttendanceSummary> {
  const params: Record<string, string> = {}
  if (schoolId) params.schoolId = schoolId
  for (const [key, value] of Object.entries(range)) if (value) params[key] = value
  return apiGet<StudentAttendanceSummary>(`/academics/attendance/student/${studentId}/summary`, params)
}

// ============================================================================
// SECTION ATTENDANCE (Ed-Fi: StudentSectionAttendanceEvent)
// ============================================================================

export interface CreateSectionAttendanceParams {
  studentId: string
  sectionId: string
  schoolId: string
  date: string
  status: AttendanceStatus
  academicYearId?: string
  checkInTime?: string
  notes?: string
  excuseReason?: string
  /** edforge#1767: sent only behind acadSectionAttendanceVersioning. */
  expectedVersion?: number
  mutationId?: string
}

export interface BulkSectionAttendanceRecord {
  studentId: string
  studentName?: string
  status: AttendanceStatus
  checkInTime?: string
  // Sprint 1.5 — carry the attendance reason on the bulk path (shared-types
  // 0.70.0 added these to bulkSectionAttendanceRecordSchema). Previously dropped
  // before the request, so the UI-selected reason never reached the server.
  excuseType?: string
  excuseReason?: string
  notes?: string
  /** The version of the mark the teacher saw; 0 when none was shown (edforge#1659). */
  expectedVersion?: number
}

export interface BulkSectionAttendanceParams {
  sectionId: string
  date: string
  schoolId: string
  academicYearId?: string
  records: BulkSectionAttendanceRecord[]
  /** One per deliberate Save, reused on every retry of it (edforge#1659). */
  mutationId?: string
}

export interface SectionAttendanceRecord {
  sectionAttendanceId: string
  studentId: string
  studentName?: string
  schoolId: string
  sectionId: string
  courseName?: string
  courseCode?: string
  date: string
  status: AttendanceStatus
  checkInTime?: string
  checkOutTime?: string
  durationMinutes?: number
  excuseType?: string
  excuseReason?: string
  notes?: string
  parentNotified: boolean
  parentNotifiedAt?: string
  createdAt: string
  updatedAt: string
  createdBy?: string
  updatedBy?: string
  version?: number
}

export interface BulkSectionAttendanceResponse {
  success: boolean
  date: string
  schoolId: string
  sectionId: string
  totalProcessed: number
  recordsCreated: number
  recordsUpdated: number
  errors: Array<{ studentId: string; error: string }>
  /** One per row, from servers with edforge#1659; typed here until shared-types is republished. */
  outcomes?: BulkRowOutcome[]
}

/**
 * Record single section attendance
 * POST /academics/section-attendance
 */
export async function recordSectionAttendance(
  data: CreateSectionAttendanceParams
): Promise<SectionAttendanceRecord> {
  return apiPost<SectionAttendanceRecord>('/academics/section-attendance', data)
}

/**
 * Record bulk section attendance
 * POST /academics/section-attendance/bulk
 */
export async function recordBulkSectionAttendance(
  data: BulkSectionAttendanceParams
): Promise<BulkSectionAttendanceResponse> {
  if (DEBUG) console.debug('[Academics Service] recordBulkSectionAttendance', {
    batchSize: data.records.length,
    sectionId: data.sectionId,
    date: data.date,
  })
  return apiPost<BulkSectionAttendanceResponse>('/academics/section-attendance/bulk', data)
}

/**
 * Get section attendance by date
 * GET /academics/section-attendance?sectionId=&schoolId=&date=
 */
export async function getSectionAttendanceByDate(
  sectionId: string,
  schoolId: string,
  date: string,
): Promise<{ items: SectionAttendanceRecord[]; hasMore: boolean }> {
  return apiGet<{ items: SectionAttendanceRecord[]; hasMore: boolean }>(
    '/academics/section-attendance',
    { sectionId, schoolId, date },
  )
}

/**
 * Get student section attendance history
 * GET /academics/section-attendance/student/:studentId?sectionId=&schoolId=&startDate=&endDate=
 */
export async function getStudentSectionAttendance(
  studentId: string,
  params?: { sectionId?: string; schoolId?: string; startDate?: string; endDate?: string }
): Promise<SectionAttendanceRecord[]> {
  const queryParams: Record<string, string> = {}
  if (params?.sectionId) queryParams.sectionId = params.sectionId
  if (params?.schoolId) queryParams.schoolId = params.schoolId
  if (params?.startDate) queryParams.startDate = params.startDate
  if (params?.endDate) queryParams.endDate = params.endDate
  return apiGet<SectionAttendanceRecord[]>(
    `/academics/section-attendance/student/${studentId}`,
    queryParams,
  )
}

/**
 * Update section attendance (correction)
 * PATCH /academics/section-attendance/:date/:sectionId/:studentId?schoolId=
 */
export async function updateSectionAttendance(
  date: string,
  sectionId: string,
  studentId: string,
  data: { status?: AttendanceStatus; notes?: string; excuseReason?: string; expectedVersion?: number; mutationId?: string },
  schoolId?: string,
): Promise<SectionAttendanceRecord> {
  const url = schoolId
    ? `/academics/section-attendance/${date}/${sectionId}/${studentId}?schoolId=${schoolId}`
    : `/academics/section-attendance/${date}/${sectionId}/${studentId}`
  return apiPatch<SectionAttendanceRecord>(url, data)
}

/**
 * Clear one student's saved mark for a date, audited
 * DELETE /academics/section-attendance/:date/:sectionId/:studentId?schoolId=
 */
export async function clearSectionAttendance(
  date: string,
  sectionId: string,
  studentId: string,
  schoolId: string,
  opts: { expectedVersion?: number; mutationId?: string } = {},
): Promise<void> {
  const query = new URLSearchParams({ schoolId })
  if (opts.expectedVersion !== undefined) query.set('expectedVersion', String(opts.expectedVersion))
  if (opts.mutationId) query.set('mutationId', opts.mutationId)
  await apiDelete(`/academics/section-attendance/${date}/${sectionId}/${studentId}?${query.toString()}`)
}

export interface ResolveSchoolDayParams {
  schoolId: string
  resolution: 'keep_direct' | 'use_sections'
  /** The school-day row's `version` as loaded. */
  expectedVersion: number
  reason?: string
}

/**
 * Decide a school day recorded directly that section attendance now disagrees with
 * (`legacyConflict: 'DIRECT_WITH_SECTIONS'`). Call only behind acadAttendanceConflictResolve (edforge#1767).
 * PATCH /academics/attendance/:date/:studentId
 */
export async function resolveSchoolDay(date: string, studentId: string, body: ResolveSchoolDayParams): Promise<unknown> {
  return apiPatch<unknown>(`/academics/attendance/${date}/${studentId}`, body)
}

/**
 * Resolve the effective attendance policy (mode + counting policy) for a school.
 * Mode is the realigned enum (daily_presence | per_section_granular); legacy
 * daily/period/both values are coerced server-side. Source is school override →
 * archetype → platform.
 * GET /academics/attendance/policy?schoolId=
 */
export async function getAttendancePolicy(
  schoolId: string,
): Promise<AttendancePolicyResponseDto> {
  return apiGet<AttendancePolicyResponseDto>('/academics/attendance/policy', { schoolId })
}

/**
 * Cross-section presence locks for a school + date: each student's day-presence is
 * "locked" by the first section that marked them, so subsequent sections show the
 * lock under daily_presence. Read-only / policy-agnostic.
 * GET /academics/attendance/presence-locks?schoolId=&date=
 */
export async function getPresenceLocks(
  schoolId: string,
  date: string,
): Promise<PresenceLockResponseDto> {
  return apiGet<PresenceLockResponseDto>('/academics/attendance/presence-locks', { schoolId, date })
}

/** One student's month (shared-types `monthlyAttendanceReportRowSchema`, 0.106, not yet published). */
export interface MonthlyAttendanceReportRow {
  studentId: string
  studentName?: string
  gradeLevel?: string
  presentDays: number
  absentDays: number
  excusedDays: number
  totalSchoolDays: number
  schoolDays: number
  reportingId: string
  reportingGradeLevel?: string
  /** edforge#1769, absent on older servers. Percent to one decimal; null when not computable. */
  attendedDays?: number
  halfDays?: number
  expectedRate?: number | null
  markedRate?: number | null
  coveragePct?: number | null
}

/** edforge#1769: what the report left out or could not place. */
export interface MonthlyAttendanceAnomalies {
  orphanRecords: number
  outOfSpanRecords: number
  offCalendarRecords: number
  pendingStudents: number
  undatedExitStudents: number
  items?: Array<{ studentId: string; kind: 'orphan' | 'out_of_span' | 'off_calendar' | 'pending' | 'undated_exit'; dates?: string[] }>
}

export interface MonthlyAttendanceTotals {
  schoolDays?: number
  totalSchoolDays?: number
  attendedDays?: number
  iemisAttendanceDays?: number
  expectedRate?: number | null
  markedRate?: number | null
  coveragePct?: number | null
}

export interface MonthlyAttendanceReport {
  schoolId: string
  academicYearId: string
  calendarSystem: string
  calendarMonth: string
  startDate: string
  endDate: string
  generatedAt: string
  throughDate: string
  schoolDays: number
  missingClassroomDays: Array<{ date: string; sectionIds: string[] }>
  excludedTestRecords: number
  reportingIdMissingCount: number
  reportingGradeUnmappedCount: number
  rowCount: number
  rows: MonthlyAttendanceReportRow[]
  totals?: MonthlyAttendanceTotals
  anomalies?: MonthlyAttendanceAnomalies
  /** False when records or students could not be placed; the figures are then partial. */
  complete?: boolean
  file?: { templateId: string; fileName: string; contentType: 'text/csv'; content: string }
}

/**
 * GET /academics/attendance/monthly-report. `calendarMonth` is a month of the school's own
 * calendar (`2083-08` is Mangsir 2083 for a BS school). `format: 'auto'` adds the file in the
 * template the platform picks for the school's archetype and records the download.
 */
export async function getMonthlyAttendanceReport(
  schoolId: string,
  academicYearId: string,
  calendarMonth: string,
  format: 'json' | 'auto' = 'json',
): Promise<MonthlyAttendanceReport> {
  return apiGet<MonthlyAttendanceReport>('/academics/attendance/monthly-report', { schoolId, academicYearId, calendarMonth, format })
}

// ============================================================================
// ENROLLMENT MANAGEMENT OPERATIONS
// ============================================================================

export interface EnrollmentFilterParams {
  gradeLevel?: string
  status?: string
  /** Student name or student number (≥ 2 characters). */
  search?: string
  limit?: number
  cursor?: string
}

export interface EnrollmentListResponse {
  items: EnrollmentResponseDto[]
  hasMore: boolean
  lastEvaluatedKey?: string
  /** The server's read budget ran out before the page filled (Sprint 11 Phase 2). */
  partial?: boolean
  total?: number
}

export interface EnrollmentSummaryResponse {
  totalEnrolled: number
  byGradeLevel: Record<string, number>
  byStatus: Record<string, number>
}

/**
 * Withdrawal params aligned with shared-types WithdrawStudentDto
 */
export interface WithdrawStudentParams {
  withdrawalDate: string
  reason: string
  notes?: string
  lastDayAttended?: string
  exitCode?: string
  exitWithdrawTypeDescriptor?: string
  /** 409 TRANSFER_CERTIFICATE_DISABLED while `acadTransferCertificate` is off. */
  transferCertificate?: TransferCertificate
}

/**
 * Transfer params aligned with shared-types TransferStudentDto
 */
export interface TransferStudentParams {
  newSchoolId: string
  effectiveDate: string
  transferReason?: string
  notes?: string
  newGradeLevel?: string
  sendRecords?: boolean
  transferCertificate?: TransferCertificate
}

/**
 * List enrollments for a school year
 * GET /academics/schools/:schoolId/years/:yearId/enrollments
 */
export async function getEnrollments(
  schoolId: string,
  yearId: string,
  params?: EnrollmentFilterParams
): Promise<EnrollmentListResponse> {
  if (DEBUG) console.debug('[Academics Service] getEnrollments', {
    schoolId,
    yearId,
    gradeLevel: params?.gradeLevel,
    status: params?.status,
  })
  const queryParams: Record<string, unknown> = {}
  if (params?.gradeLevel) queryParams.gradeLevel = params.gradeLevel
  if (params?.status) queryParams.status = params.status
  if (params?.search) queryParams.search = params.search
  if (params?.limit) queryParams.limit = params.limit
  if (params?.cursor) queryParams.cursor = params.cursor
  return apiGet<EnrollmentListResponse>(
    `/academics/schools/${schoolId}/years/${yearId}/enrollments`,
    queryParams
  )
}

/**
 * Get enrollment summary for a school year
 * GET /academics/schools/:schoolId/years/:yearId/enrollments/summary
 */
export async function getEnrollmentSummary(
  schoolId: string,
  yearId: string,
  /** YYYY-MM-DD: window recent enrollments and withdrawals from here (edforge#1770, behind acadSectionsSetup). */
  since?: string,
): Promise<EnrollmentSummaryResponse> {
  return apiGet<EnrollmentSummaryResponse>(
    `/academics/schools/${schoolId}/years/${yearId}/enrollments/summary`,
    since ? { since } : undefined,
  )
}

/**
 * Withdraw a student from enrollment
 * POST /academics/schools/:schoolId/years/:yearId/students/:studentId/withdraw
 */
export async function withdrawStudent(
  schoolId: string,
  yearId: string,
  studentId: string,
  data: WithdrawStudentParams
): Promise<void> {
  return apiPost(
    `/academics/schools/${schoolId}/years/${yearId}/students/${studentId}/withdraw`,
    data
  )
}

/**
 * Transfer a student to another school
 * POST /academics/schools/:schoolId/years/:yearId/students/:studentId/transfer
 */
export async function transferStudent(
  schoolId: string,
  yearId: string,
  studentId: string,
  data: TransferStudentParams
): Promise<EnrollmentResponseDto> {
  return apiPost(
    `/academics/schools/${schoolId}/years/${yearId}/students/${studentId}/transfer`,
    data
  )
}

/**
 * Change a student's enrollment this year (grade level, notes). The backend
 * also updates the student's current grade.
 * PATCH /academics/schools/:schoolId/years/:yearId/students/:studentId/enrollment
 */
export async function updateStudentEnrollment(
  schoolId: string,
  yearId: string,
  studentId: string,
  data: { gradeLevel?: string; notes?: string },
): Promise<EnrollmentResponseDto> {
  return apiPatch<EnrollmentResponseDto>(
    `/academics/schools/${schoolId}/years/${yearId}/students/${studentId}/enrollment`,
    data,
  )
}

/** The no-show body: a catalog exit type (the server defaults to "No show") and a note of at most 500 characters. */
export interface MarkNoShowBody {
  exitWithdrawTypeDescriptor?: string
  notes?: string
}

/**
 * Mark an enrollment as no-show: the student never attended, so the enrollment
 * is withdrawn today and their classroom places end.
 * POST /academics/schools/:schoolId/years/:yearId/students/:studentId/no-show
 */
export async function markNoShow(
  schoolId: string,
  yearId: string,
  studentId: string,
  body: MarkNoShowBody = {},
): Promise<EnrollmentResponseDto> {
  return apiPost(
    `/academics/schools/${schoolId}/years/${yearId}/students/${studentId}/no-show`,
    body
  )
}

/**
 * Close all open enrollments for a completed academic year
 * POST /academics/schools/:schoolId/years/:yearId/enrollments/close-year
 */
export async function closeAcademicYearEnrollments(
  schoolId: string,
  yearId: string,
  lastDayOfSchool: string,
): Promise<{ closed: number; alreadyClosed: number; errors: number }> {
  return apiPost(
    `/academics/schools/${schoolId}/years/${yearId}/enrollments/close-year`,
    { lastDayOfSchool }
  )
}

/**
 * Export enrollments as CSV file download
 * GET /academics/schools/:schoolId/years/:yearId/enrollments/export
 */
export function getEnrollmentExportUrl(schoolId: string, yearId: string): string {
  return `/academics/schools/${schoolId}/years/${yearId}/enrollments/export`
}

// ============================================================================
// GRADING POLICY & GRADE TYPES (from @aibrains/shared-types)
// ============================================================================

import type {
  AssessmentCategory,
  GradingPolicyResponseDto,
  CreateGradingPolicyDto,
  UpdateGradingPolicyDto,
  GradingScaleEntryDto,
  CategoryWeightDto,
  GradeOverviewResponseDto,
  BulkFinalizeParamsDto,
  BulkFinalizeResponseDto,
} from '@aibrains/shared-types'
export type { AssessmentCategory } from '@aibrains/shared-types'

// Backward-compatible aliases for existing consumers
export type GradingScaleEntry = GradingScaleEntryDto
export type CategoryWeight = CategoryWeightDto
export type GradingPolicyResponse = GradingPolicyResponseDto
export type CreateGradingPolicyParams = CreateGradingPolicyDto & GradingPolicySchemeFields
export type UpdateGradingPolicyParams = UpdateGradingPolicyDto & GradingPolicySchemeFields

/**
 * List grading policies for a school
 * GET /academics/grading-policies?schoolId=
 */
export async function getGradingPolicies(
  schoolId: string
): Promise<GradingPolicyResponse[]> {
  const result = await apiGet<GradingPolicyResponse[] | { items: GradingPolicyResponse[] }>(
    '/academics/grading-policies',
    { schoolId }
  )
  return Array.isArray(result) ? result : result.items
}

/**
 * Get a single grading policy
 * GET /academics/grading-policies/:id?schoolId=
 */
export async function getGradingPolicy(
  policyId: string,
  schoolId: string
): Promise<GradingPolicyResponse> {
  return apiGet<GradingPolicyResponse>(`/academics/grading-policies/${policyId}`, { schoolId })
}

/**
 * Create a grading policy
 * POST /academics/grading-policies
 */
export async function createGradingPolicy(
  data: CreateGradingPolicyParams
): Promise<GradingPolicyResponse> {
  return apiPost<GradingPolicyResponse>('/academics/grading-policies', data)
}

/**
 * Update a grading policy
 * PATCH /academics/grading-policies/:id?schoolId=
 */
export async function updateGradingPolicy(
  policyId: string,
  schoolId: string,
  data: UpdateGradingPolicyParams
): Promise<GradingPolicyResponse> {
  return apiPatch<GradingPolicyResponse>(
    `/academics/grading-policies/${policyId}?schoolId=${schoolId}`,
    data
  )
}

// ============================================================================
// GRADE OPERATIONS
// ============================================================================

export interface AssignmentInfo {
  assignmentId?: string
  assignmentName: string
  assignmentType: string
  categoryId: string
  assessmentCategory?: AssessmentCategory
  possiblePoints: number
  earnedPoints?: number
  dueDate?: string
}

export interface RecordGradeParams {
  studentId: string
  studentName?: string
  courseId: string
  courseName?: string
  sectionId: string
  schoolId: string
  termId: string
  academicYearId: string
  teacherId: string
  assignment: AssignmentInfo
}

export interface BulkGradeRecord {
  studentId: string
  studentName?: string
  earnedPoints?: number
  isMissing?: boolean
  isExcused?: boolean
}

export interface RecordBulkGradesParams {
  courseId: string
  courseName?: string
  sectionId: string
  schoolId: string
  termId: string
  academicYearId: string
  teacherId: string
  assignment: AssignmentInfo
  grades: BulkGradeRecord[]
}

export interface GradeRecord {
  gradeId: string
  studentId: string
  studentName?: string
  courseId: string
  courseName?: string
  sectionId?: string
  termId: string
  assignments: Array<{
    assignmentId: string
    assignmentName: string
    assignmentType: string
    categoryId: string
    assessmentCategory?: AssessmentCategory
    possiblePoints: number
    earnedPoints?: number
    isMissing?: boolean
    isExcused?: boolean
    dueDate?: string
    gradedAt: string
  }>
  numericGrade: number
  letterGrade: string
  gpaPoints: number
  isFinal: boolean
  createdAt: string
  updatedAt: string
}

export interface SectionGradebookResponse {
  sectionId: string
  termId: string
  grades: GradeRecord[]
}

export interface StudentGradesResponse {
  studentId: string
  grades: GradeRecord[]
  gpa?: {
    termGpa: number
    cumulativeGpa: number
    weightedGpa: number
  }
}

/**
 * Record a single assignment grade
 * POST /academics/grades/record
 */
export async function recordGrade(
  data: RecordGradeParams
): Promise<void> {
  if (DEBUG) console.debug('[Academics Service] recordGrade', { studentId: data.studentId, sectionId: data.sectionId })
  return apiPost('/academics/grades/record', data)
}

/**
 * Record bulk grades for a section/assignment
 * POST /academics/grades/record/bulk
 */
export async function recordBulkGrades(
  data: RecordBulkGradesParams
): Promise<{ recorded: number; errors: Array<{ studentId: string; error: string }> }> {
  return apiPost('/academics/grades/record/bulk', data)
}

/**
 * Get section gradebook (all students' grades)
 * GET /academics/grades/section/:sectionId?schoolId=&termId=
 *
 * Backend returns GradeResponseDto[] (plain array).
 * We normalize to SectionGradebookResponse for consistent frontend consumption.
 */
export async function getSectionGrades(
  sectionId: string,
  params: { schoolId: string; termId?: string }
): Promise<SectionGradebookResponse> {
  if (DEBUG) console.debug('[Academics Service] getSectionGrades', { sectionId, termId: params.termId })
  const response = await apiGet<GradeRecord[] | SectionGradebookResponse>(
    `/academics/grades/section/${sectionId}`,
    params
  )
  // Normalize: backend returns plain array, frontend expects { grades: [] }
  if (Array.isArray(response)) {
    return {
      sectionId,
      termId: params.termId || '',
      grades: response,
    }
  }
  return response
}

// GradeOverviewResponse and BulkFinalize types aliased from shared-types (see imports above)
export type GradeOverviewResponse = GradeOverviewResponseDto
export type BulkFinalizeParams = BulkFinalizeParamsDto
export type BulkFinalizeResponse = BulkFinalizeResponseDto

/**
 * Get grade overview for a school
 * GET /academics/grades/overview?schoolId=&academicYearId=
 */
export async function getGradeOverview(
  params: { schoolId: string; academicYearId: string }
): Promise<GradeOverviewResponse> {
  return apiGet<GradeOverviewResponse>('/academics/grades/overview', params)
}

/**
 * Get student's grades
 * GET /academics/students/:id/grades?schoolId=&academicYearId=&termId=
 */
export async function getStudentGrades(
  studentId: string,
  params?: { schoolId?: string; academicYearId?: string; termId?: string }
): Promise<StudentGradesResponse> {
  return apiGet<StudentGradesResponse>(`/academics/students/${studentId}/grades`, params)
}

/**
 * Finalize a grade (lock it)
 * PATCH /academics/grades/:gradeId/finalize?schoolId=
 */
export async function finalizeGrade(gradeId: string, schoolId?: string): Promise<void> {
  const url = schoolId
    ? `/academics/grades/${gradeId}/finalize?schoolId=${schoolId}`
    : `/academics/grades/${gradeId}/finalize`
  return apiPatch(url, {})
}

/**
 * Bulk-finalize all grades for a section in a term
 * POST /academics/grades/finalize/bulk
 */
export async function bulkFinalizeGrades(
  data: BulkFinalizeParams
): Promise<BulkFinalizeResponse> {
  return apiPost<BulkFinalizeResponse>('/academics/grades/finalize/bulk', data)
}

/**
 * Reopen a classroom's finalized grades for a term, audited with the reason
 * POST /academics/grades/unfinalize/bulk
 */
export async function bulkUnfinalizeGrades(data: BulkUnfinalizeBody): Promise<BulkUnfinalizeResult> {
  return apiPost<BulkUnfinalizeResult>('/academics/grades/unfinalize/bulk', data)
}

/**
 * Rename an assessment or change its points on every grade in the classroom term
 * PATCH /academics/grades/assessments/:assignmentId
 */
export async function updateAssessment(assignmentId: string, data: UpdateAssessmentBody): Promise<AssessmentChangeResult> {
  return apiPatch<AssessmentChangeResult>(`/academics/grades/assessments/${encodeURIComponent(assignmentId)}`, data)
}

/**
 * Delete an assessment and its marks from every grade in the classroom term
 * DELETE /academics/grades/assessments/:assignmentId?schoolId=&sectionId=&courseId=&termId=
 */
export async function deleteAssessment(assignmentId: string, ref: AssessmentRef): Promise<AssessmentChangeResult> {
  const query = new URLSearchParams({ schoolId: ref.schoolId, sectionId: ref.sectionId, courseId: ref.courseId, termId: ref.termId })
  return apiDelete<AssessmentChangeResult>(`/academics/grades/assessments/${encodeURIComponent(assignmentId)}?${query}`)
}

// ============================================================================
// COURSE OFFERING CRUD OPERATIONS (Sprint 3)
// ============================================================================

/**
 * List course offerings with optional filters
 * GET /academics/course-offerings
 */
export async function getCourseOfferings(
  params: CourseOfferingFilterDto & PaginationQuery
): Promise<CourseOfferingListResponseDto> {
  const queryParams: Record<string, unknown> = {}

  if (params.schoolId) queryParams.schoolId = params.schoolId
  if (params.courseId) queryParams.courseId = params.courseId
  if (params.academicSessionId) queryParams.academicSessionId = params.academicSessionId
  if (params.limit) queryParams.limit = params.limit
  if (params.cursor) queryParams.cursor = params.cursor

  return apiGet<CourseOfferingListResponseDto>('/academics/course-offerings', queryParams)
}

/**
 * Get course offering by ID
 * GET /academics/course-offerings/:id?schoolId=
 */
export async function getCourseOffering(
  courseOfferingId: string,
  schoolId: string
): Promise<CourseOfferingResponseDto> {
  return apiGet<CourseOfferingResponseDto>(
    `/academics/course-offerings/${courseOfferingId}`,
    { schoolId }
  )
}

/**
 * Create a new course offering
 * POST /academics/course-offerings
 */
export async function createCourseOffering(
  data: CreateCourseOfferingDto
): Promise<CourseOfferingResponseDto> {
  return apiPost<CourseOfferingResponseDto>('/academics/course-offerings', data)
}

/**
 * Update course offering
 * PATCH /academics/course-offerings/:id?schoolId=
 */
export async function updateCourseOffering(
  courseOfferingId: string,
  schoolId: string,
  data: UpdateCourseOfferingDto
): Promise<CourseOfferingResponseDto> {
  return apiPatch<CourseOfferingResponseDto>(
    `/academics/course-offerings/${courseOfferingId}?schoolId=${schoolId}`,
    data
  )
}

/**
 * Delete course offering
 * DELETE /academics/course-offerings/:id?schoolId=
 */
export async function deleteCourseOffering(
  courseOfferingId: string,
  schoolId: string
): Promise<void> {
  return apiDelete(`/academics/course-offerings/${courseOfferingId}?schoolId=${schoolId}`)
}

// ============================================================================
// CROSS-SERVICE: IDENTITY CLASS PERIODS & LOCATIONS (Sprint 3)
// ============================================================================

/**
 * List class periods for a school (Identity service via API Gateway)
 * GET /schools/:schoolId/class-periods
 */
export async function getClassPeriods(
  schoolId: string
): Promise<ClassPeriodListResponseDto> {
  return apiGet<ClassPeriodListResponseDto>(`/schools/${schoolId}/class-periods`)
}

/**
 * List locations/rooms for a school (Identity service via API Gateway)
 * GET /schools/:schoolId/locations
 */
export async function getLocations(
  schoolId: string
): Promise<LocationListResponseDto> {
  return apiGet<LocationListResponseDto>(`/schools/${schoolId}/locations`)
}

// ============================================================================
// CALENDAR DATE CHECK (Sprint 5)
// ============================================================================

export interface CalendarDateInfo {
  calendarDateId: string
  schoolId: string
  date: string
  isInstructionalDay: boolean
  isHoliday: boolean
  isWeekend: boolean
  dayOfWeek: string
  calendarEvents?: Array<{
    description?: string
    isAllDay?: boolean
    eventType: string
  }>
}

/**
 * Check calendar date for attendance validation
 * GET /schools/:schoolId/calendar-dates/:date
 * Returns null if the date is not found (404)
 */
export async function getCalendarDate(
  schoolId: string,
  date: string
): Promise<CalendarDateInfo | null> {
  try {
    return await apiGet<CalendarDateInfo>(
      `/schools/${schoolId}/calendar-dates/${date}`
    )
  } catch (error: any) {
    if (error.response?.status === 404) return null
    throw error
  }
}

/**
 * The school calendar's days in a range (inclusive)
 * GET /schools/:schoolId/calendar-dates?startDate&endDate
 */
export async function getCalendarDays(
  schoolId: string,
  startDate: string,
  endDate: string
): Promise<CalendarDateInfo[]> {
  const result = await apiGet<{ items: CalendarDateInfo[] }>(`/schools/${schoolId}/calendar-dates`, {
    startDate,
    endDate,
    limit: 100,
  })
  return result.items ?? []
}

/**
 * The school calendar's named blocks (events, closures, exam weeks) that touch
 * a range, first page only: the Academics overview lists the next few.
 * GET /calendar-blocks?schoolId&from&to
 */
export async function getCalendarBlocks(
  schoolId: string,
  from: string,
  to: string,
  signal?: AbortSignal,
): Promise<CalendarBlockListItemDto[]> {
  const res = await apiGet<CalendarBlockListResponseDto>('/calendar-blocks', { schoolId, from, to, limit: 50 }, { signal })
  return res.items ?? []
}

// ============================================================================
// ATTENDANCE TREND (Sprint 5)
// ============================================================================

/**
 * Get attendance trend data (for line chart)
 * GET /academics/attendance/trend?schoolId=&startDate=&endDate=
 */
export async function getAttendanceTrend(
  schoolId: string,
  startDate: string,
  endDate: string,
): Promise<DailyAttendanceSummary[]> {
  if (DEBUG) console.debug('[Academics Service] getAttendanceTrend', { schoolId, startDate, endDate })
  return apiGet<DailyAttendanceSummary[]>('/academics/attendance/trend', {
    schoolId,
    startDate,
    endDate,
  })
}

// ============================================================================
// ATTENDANCE ALERTS (Sprint 5)
// ============================================================================

export interface AttendanceAlert {
  studentId: string
  studentName: string
  gradeLevel?: string
  attendanceRate: number
  totalDays: number
  absentDays: number
  trend: 'improving' | 'declining' | 'stable'
}

export interface AttendanceOverviewResponse {
  todaySummary: DailyAttendanceSummary & { totalRecorded: number; remote?: number }
  sectionCompletion: {
    totalSections: number
    sectionsWithAttendance: number
    sections: Array<{
      sectionId: string
      sectionNumber: string
      courseName: string
      studentCount: number
      recordedCount: number
      /** Students recorded as attending (any status but absent or excused). Absent on older servers. */
      presentCount?: number
      isComplete: boolean
      /** Whether the classroom is due to take attendance today, by the policy in `effectiveMode`. */
      expected?: boolean
      /** The classroom keeps the school's daily register. */
      keepsDailyRegister?: boolean
    }>
    /** The classroom reads failed: the counts are unknown, not zero. */
    unavailable?: true
  }
  /** From the school calendar; absent when the calendar can't be read. */
  isInstructionalDay?: boolean
  /**
   * The attendance policy in force; each classroom's `expected` follows it.
   * Absent on older servers and when the policy cannot be resolved.
   */
  effectiveMode?: AttendancePolicy
  trend: DailyAttendanceSummary[]
  periodAverages: {
    last7Days: number
    last30Days: number
    academicYear: number
  }
  atRiskStudents: AttendanceAlert[]
  totalAtRiskCount: number
  absenceBreakdown: {
    unexcused: number
    excused: number
    late: number
    halfDay: number
    remote: number
  }
  dayOfWeekPattern: Record<string, { avgRate: number; avgAbsent: number }>
  /** ACAD-7.B07: attendance by each student's own grade and by weekday, when the server sends it. */
  breakdowns?: AttendanceBreakdownsDto
}

/**
 * Get students with attendance below threshold
 * GET /academics/attendance/alerts?schoolId=&academicYearId=&threshold=&startDate=&endDate=
 */
export async function getAttendanceAlerts(
  schoolId: string,
  academicYearId: string,
  threshold: number = 90,
  startDate: string,
  endDate: string,
): Promise<AttendanceAlertsResult> {
  if (DEBUG) console.debug('[Academics Service] getAttendanceAlerts', { threshold, academicYearId })
  const res = await apiGet<{ alerts: AttendanceAlert[]; totalAtRiskCount?: number } | AttendanceAlert[]>(
    '/academics/attendance/alerts',
    { schoolId, academicYearId, threshold, startDate, endDate },
  )
  if (Array.isArray(res)) return { alerts: res }
  return { alerts: res.alerts, totalAtRiskCount: res.totalAtRiskCount }
}

/** The listed students, and how many are below the threshold in all when the list is capped. */
export interface AttendanceAlertsResult {
  alerts: AttendanceAlert[]
  totalAtRiskCount?: number
}

export interface StudentAttendanceTrend {
  rate: number
  series: number[]
  trend: 'improving' | 'declining' | 'stable'
  totalDays: number
  absentDays: number
}

/**
 * Batch per-student attendance trend for the roster sparkline (Sprint 2).
 * GET /academics/attendance/student-trends?schoolId=&studentIds=<csv>&startDate=&endDate=
 * Returns a studentId → trend map (only students with records in the window).
 */
export async function getAttendanceStudentTrends(
  schoolId: string,
  studentIds: string[],
  startDate: string,
  endDate: string,
  signal?: AbortSignal,
): Promise<Record<string, StudentAttendanceTrend>> {
  if (studentIds.length === 0) return {}
  if (DEBUG) console.debug('[Academics Service] getAttendanceStudentTrends', { count: studentIds.length })
  const res = await apiGet<{ trends: Record<string, StudentAttendanceTrend> }>(
    '/academics/attendance/student-trends',
    { schoolId, studentIds: studentIds.join(','), startDate, endDate },
    { signal },
  )
  return res?.trends ?? {}
}

// ============================================================================
// ATTENDANCE OVERVIEW (Task 1.13)
// ============================================================================

/**
 * Get attendance overview (aggregate dashboard endpoint)
 * GET /academics/attendance/overview?schoolId=&academicYearId=&date=
 */
export async function getAttendanceOverview(
  params: { schoolId: string; academicYearId: string; date: string },
  signal?: AbortSignal,
): Promise<AttendanceOverviewResponse> {
  // Signal lets react-query abort a superseded fetch — rapid date navigation
  // would otherwise stack heavy aggregate requests on the server.
  return apiGet<AttendanceOverviewResponse>('/academics/attendance/overview', params, { signal })
}

/**
 * NET-1 (#752): every open classroom of a school with its student count, the
 * day's attendance and the term's gradebook figures, in one read instead of
 * three per classroom.
 * GET /academics/sections/summary?schoolId=&termId=&date=&academicYearId=
 */
export async function getSectionsSummary(
  params: SectionsSummaryQueryDto,
  signal?: AbortSignal,
): Promise<SectionsSummaryResponseDto> {
  return apiGet<SectionsSummaryResponseDto>('/academics/sections/summary', params, { signal })
}

// ============================================================================
// PARENT PORTAL ACCESS
// ============================================================================

/**
 * Repair one guardian's portal link from their email: an existing account is
 * linked, else one is made and invited (or queued, answering `missing`).
 * POST /academics/students/:id/guardians/:guardianId/repair-link?schoolId=
 */
export async function repairGuardianLink(studentId: string, guardianId: string, schoolId: string): Promise<GuardianLinkResultDto> {
  return apiPost<GuardianLinkResultDto>(`/academics/students/${studentId}/guardians/${guardianId}/repair-link?schoolId=${schoolId}`)
}

/**
 * Give a student a portal login: a new account with an emailed invitation, or their existing account linked.
 * POST /academics/students/:id/account?schoolId=
 */
export async function createStudentAccount(studentId: string, schoolId: string, body: StudentLoginBody): Promise<StudentLoginResult> {
  return apiPost<StudentLoginResult>(`/academics/students/${studentId}/account?schoolId=${schoolId}`, body)
}

/**
 * The school's guardians, found by name, contact or child, with contacts masked for roles that may not see them.
 * GET /academics/schools/:schoolId/guardians
 */
export async function getGuardianDirectory(schoolId: string, query: GuardianDirectoryQueryDto = {}): Promise<GuardianDirectoryPageDto> {
  return apiGet<GuardianDirectoryPageDto>(`/academics/schools/${schoolId}/guardians`, query)
}

/**
 * The school's contacts, one adult per row (Ed-Fi Contact, #1625/#1626).
 * `source: 'projection'` rows are guardians not yet back-filled into a
 * Contact: listed so no one disappears, read-only until they are.
 * GET /academics/schools/:schoolId/contacts
 */
export async function getContacts(schoolId: string, query: ContactListQuery = {}): Promise<ContactListPageDto> {
  return apiGet<ContactListPageDto>(`/academics/schools/${schoolId}/contacts`, {
    ...query,
    ...(query.missingPhone !== undefined && { missingPhone: String(query.missingPhone) }),
  })
}

export interface ContactListQuery {
  search?: string
  familyId?: string
  missingPhone?: boolean
  portalLink?: 'linked' | 'unlinked'
  mode?: 'list' | 'candidateMatches'
  limit?: number
  cursor?: string
}

/** Every guardian of the school's current students, every page; for lists built in the browser. */
export async function getEveryGuardian(schoolId: string): Promise<GuardianDirectoryPageDto['items']> {
  const out: GuardianDirectoryPageDto['items'] = []
  let cursor: string | undefined
  do {
    const page = await getGuardianDirectory(schoolId, { limit: 100, ...(cursor ? { cursor } : {}) })
    out.push(...page.items)
    cursor = page.hasMore ? page.lastEvaluatedKey : undefined
  } while (cursor)
  return out
}

/**
 * Link guardian rows of different students as one person (409 SHARED_CONTACTS_DISABLED while `acadSharedContacts` is off).
 * POST /academics/schools/:schoolId/contacts
 */
export async function linkSharedContact(schoolId: string, members: SharedContactMember[]): Promise<SharedContact> {
  return apiPost<SharedContact>(`/academics/schools/${schoolId}/contacts`, { members })
}

// ============================================================================
// CLASSWORK
// ============================================================================

/**
 * Get all classwork items and topics for a section
 * GET /academics/classwork?sectionId=&schoolId=
 */
export async function getClassworkItems(
  sectionId: string,
  schoolId: string
): Promise<SectionClassworkResponseDto> {
  return apiGet<SectionClassworkResponseDto>(
    `/academics/classwork?sectionId=${sectionId}&schoolId=${schoolId}`
  )
}

/**
 * Create a classwork item
 * POST /academics/classwork
 */
export async function createClassworkItem(
  data: CreateClassworkItemDto
): Promise<ClassworkItemResponseDto> {
  return apiPost<ClassworkItemResponseDto>('/academics/classwork', data)
}

/**
 * Update a classwork item
 * PATCH /academics/classwork/:itemId?schoolId=&sectionId=
 */
export async function updateClassworkItem(
  itemId: string,
  schoolId: string,
  sectionId: string,
  data: Record<string, unknown>
): Promise<ClassworkItemResponseDto> {
  return apiPatch<ClassworkItemResponseDto>(
    `/academics/classwork/${itemId}?schoolId=${schoolId}&sectionId=${sectionId}`,
    data
  )
}

/**
 * Delete a classwork item
 * DELETE /academics/classwork/:itemId?schoolId=&sectionId=
 */
export async function deleteClassworkItem(
  itemId: string,
  schoolId: string,
  sectionId: string
): Promise<void> {
  return apiDelete(
    `/academics/classwork/${itemId}?schoolId=${schoolId}&sectionId=${sectionId}`
  )
}

/**
 * Create a classwork topic
 * POST /academics/classwork/topics
 */
export async function createClassworkTopic(
  data: { sectionId: string; schoolId: string; name: string }
): Promise<ClassworkTopicResponseDto> {
  return apiPost<ClassworkTopicResponseDto>('/academics/classwork/topics', data)
}

/**
 * Update a classwork topic
 * PATCH /academics/classwork/topics/:topicId?schoolId=&sectionId=
 */
export async function updateClassworkTopic(
  topicId: string,
  schoolId: string,
  sectionId: string,
  data: { name?: string; sortOrder?: number }
): Promise<ClassworkTopicResponseDto> {
  return apiPatch<ClassworkTopicResponseDto>(
    `/academics/classwork/topics/${topicId}?schoolId=${schoolId}&sectionId=${sectionId}`,
    data
  )
}

/**
 * Delete a classwork topic
 * DELETE /academics/classwork/topics/:topicId?schoolId=&sectionId=
 */
export async function deleteClassworkTopic(
  topicId: string,
  schoolId: string,
  sectionId: string
): Promise<void> {
  return apiDelete(
    `/academics/classwork/topics/${topicId}?schoolId=${schoolId}&sectionId=${sectionId}`
  )
}

/**
 * Reorder classwork items and topics within a section
 * PATCH /academics/classwork/reorder
 */
export async function reorderClassworkItems(
  data: {
    schoolId: string
    sectionId: string
    items: Array<{ id: string; type: 'item' | 'topic'; sortOrder: number; topicId?: string | null }>
  }
): Promise<void> {
  return apiPatch('/academics/classwork/reorder', data)
}

// ============================================================================
// EXAMS (school + term scoped)
// ============================================================================

export interface ExamListParams {
  schoolId: string
  academicYearId?: string
  termId?: string
  examType?: string
  status?: ExamStatus
  isActive?: boolean
  limit?: number
  cursor?: string
  /** edforge#1770, behind acadExamReads: adds `papersMarked` and `marksLeft` to non-draft exams. */
  progress?: boolean
}

/** The progress fields `progress=true` adds; absent on a server without them. */
export type ExamProgressFields = { papersMarked?: number; marksLeft?: number }

/**
 * List exams. GET /academics/exams?schoolId=…
 */
export async function getExams(params: ExamListParams): Promise<ExamListResponseDto> {
  const queryParams: Record<string, unknown> = { schoolId: params.schoolId }
  if (params.academicYearId) queryParams.academicYearId = params.academicYearId
  if (params.termId) queryParams.termId = params.termId
  if (params.examType) queryParams.examType = params.examType
  if (params.status) queryParams.status = params.status
  if (params.isActive !== undefined) queryParams.isActive = params.isActive
  if (params.limit) queryParams.limit = params.limit
  if (params.cursor) queryParams.cursor = params.cursor
  if (params.progress) queryParams.progress = true
  return apiGet<ExamListResponseDto>('/academics/exams', queryParams)
}

export interface ExamSummary {
  examId: string
  schoolId: string
  status: ExamStatus
  papersTotal: number
  papersMarked: number
  marksExpected: number
  marksEntered: number
  marksLeft: number
  scope: 'school' | 'mine'
  papers: Array<{ examCourseId: string; courseId: string; courseName?: string; expected: number; entered: number; marksLeft: number; marked: boolean }>
  resultCards?: { draft: number; published: number }
}

/** What is entered and what is left for an exam. GET /academics/exams/{examId}?view=summary (edforge#1770, behind acadExamReads). */
export async function getExamSummary(examId: string, schoolId: string): Promise<ExamSummary> {
  return apiGet<ExamSummary>(`/academics/exams/${examId}`, { schoolId, view: 'summary' })
}

/**
 * Read the tenant archetype's allowed exam types.
 * GET /academics/exams/exam-pattern?schoolId=
 *
 * The academics permission guard answers 400 to every role but TenantAdmin
 * when `schoolId` is missing (Round 3 P1-2), so a principal or teacher got no
 * exam types. The handler ignores it once R4B-12 lands.
 */
export async function getExamPattern(schoolId: string): Promise<{ archetype: string | null; examPattern: string[] }> {
  return apiGet<{ archetype: string | null; examPattern: string[] }>('/academics/exams/exam-pattern', { schoolId })
}

/**
 * Create an exam. POST /academics/exams
 */
export async function createExam(data: CreateExamDto): Promise<ExamResponseDto> {
  return apiPost<ExamResponseDto>('/academics/exams', data)
}

/**
 * Get a single exam. GET /academics/exams/{examId}?schoolId=…
 */
export async function getExam(examId: string, schoolId: string): Promise<ExamResponseDto> {
  return apiGet<ExamResponseDto>(`/academics/exams/${examId}`, { schoolId })
}

/**
 * Update an exam's editable fields (examName / examType / dates / description).
 * PATCH /academics/exams/{examId}?schoolId=…
 *
 * Immutable: schoolId, academicYearId, termId. Only `gradeLevels` is
 * server-guarded to exam.status === 'draft'; `examType` has no status guard
 * yet (B6), so the UI locks it after Draft. Status transitions go through
 * `transitionExamStatus`.
 */
export async function updateExam(
  examId: string,
  schoolId: string,
  data: UpdateExamDto,
): Promise<ExamResponseDto> {
  return apiPatch<ExamResponseDto>(
    `/academics/exams/${examId}?schoolId=${encodeURIComponent(schoolId)}`,
    data,
  )
}

/**
 * Transition an exam's status through the lifecycle state machine.
 * PATCH /academics/exams/{examId}/status?schoolId=…
 *
 * `in_progress → closed` is what fires the result-batch Lambda (cards generate);
 * an illegal jump returns 409 EXAM_STATE_INVALID_TRANSITION.
 */
export async function transitionExamStatus(
  examId: string,
  schoolId: string,
  targetStatus: ExamStatus,
  notes?: string,
  guards: ExamTransitionGuards = {},
): Promise<ExamResponseDto> {
  const reason = guards.overrideReason?.trim()
  return apiPatch<ExamResponseDto>(
    `/academics/exams/${examId}/status?schoolId=${encodeURIComponent(schoolId)}`,
    {
      targetStatus,
      ...(notes ? { notes } : {}),
      ...(reason ? { overrideReason: reason } : {}),
      ...(guards.acknowledgeIncompleteRemarks ? { acknowledgeIncompleteRemarks: true } : {}),
    },
  )
}

/**
 * EXM-1/EXM-2: closing before the last exam day needs `overrideReason`
 * (10–500 characters, audited); publishing with cards missing a remark or
 * conduct needs `acknowledgeIncompleteRemarks`. Each is otherwise a 409.
 */
export type ExamTransitionGuards = Pick<ExamStatusTransitionDto, 'overrideReason' | 'acknowledgeIncompleteRemarks'>

/**
 * Delete an exam. DELETE /academics/exams/{examId}?schoolId=…
 * The backend deletes in any status and keeps scores and cards (B6), so the
 * UI offers it only for a Draft, or a Scheduled exam with no marks.
 */
export async function deleteExam(examId: string, schoolId: string): Promise<void> {
  return apiDelete(`/academics/exams/${examId}?schoolId=${encodeURIComponent(schoolId)}`)
}

// ============================================================================
// EXAM COURSES (subjects on an exam — Ed-Fi AssessmentSection)
// schoolId is derived server-side from the exam (no query param); only the
// POST body carries schoolId. Mutations 409 EXAM_LOCKED once status leaves
// {draft, scheduled}.
// ============================================================================

export interface ExamCourseListResult {
  items: ExamCourseResponseDto[]
  hasMore?: boolean
  lastEvaluatedKey?: string
}

/**
 * List the subjects (courses) attached to an exam.
 * GET /academics/exams/{examId}/courses?schoolId=
 */
export async function getExamCourses(examId: string, schoolId: string): Promise<ExamCourseListResult> {
  return apiGet<ExamCourseListResult>(`/academics/exams/${examId}/courses`, { schoolId })
}

/**
 * Add a subject (course) to an exam. POST /academics/exams/{examId}/courses
 */
export async function createExamCourse(
  examId: string,
  data: CreateExamCourseDto,
): Promise<ExamCourseResponseDto> {
  return apiPost<ExamCourseResponseDto>(`/academics/exams/${examId}/courses`, data)
}

/**
 * Update an exam-course's marks/credit. PATCH …/courses/{examCourseId}
 */
export async function updateExamCourse(
  examId: string,
  examCourseId: string,
  data: UpdateExamCourseDto,
): Promise<ExamCourseResponseDto> {
  return apiPatch<ExamCourseResponseDto>(`/academics/exams/${examId}/courses/${examCourseId}`, data)
}

/**
 * Remove a subject from an exam. DELETE …/courses/{examCourseId}
 */
export async function deleteExamCourse(examId: string, examCourseId: string): Promise<void> {
  return apiDelete(`/academics/exams/${examId}/courses/${examCourseId}`)
}

// ============================================================================
// EXAM SCORES (Ed-Fi StudentAssessmentScoreResult — score entry)
// Backend guards writes to exam.status ∈ {scheduled, in_progress}: 409
// EXAM_NOT_SCHEDULED (draft) / EXAM_LOCKED (closed/published). Bulk POST is
// chunked at 100 server-side; max 250 per request.
// ============================================================================

export interface ExamScoreListResult {
  items: ExamScoreResponseDto[]
  hasMore?: boolean
  lastEvaluatedKey?: string
}

export interface ExamScoresFilter {
  schoolId: string
  examCourseId?: string
  enrollmentId?: string
  /** Page size, 1–250 server-side (default 100). */
  limit?: number
  cursor?: string
}

/**
 * List scores for an exam. GET /academics/exams/{examId}/scores?schoolId=…
 */
export async function getExamScores(
  examId: string,
  filter: ExamScoresFilter,
): Promise<ExamScoreListResult> {
  const params: Record<string, unknown> = { schoolId: filter.schoolId }
  if (filter.examCourseId) params.examCourseId = filter.examCourseId
  if (filter.enrollmentId) params.enrollmentId = filter.enrollmentId
  if (filter.limit) params.limit = filter.limit
  if (filter.cursor) params.cursor = filter.cursor
  return apiGet<ExamScoreListResult>(`/academics/exams/${examId}/scores`, params)
}

/**
 * Record a single score. POST /academics/exams/{examId}/scores
 */
export async function createExamScore(
  examId: string,
  data: CreateExamScoreDto,
): Promise<ExamScoreResponseDto> {
  return apiPost<ExamScoreResponseDto>(`/academics/exams/${examId}/scores`, data)
}

/**
 * Bulk-write scores for an exam (≤250 per request; server chunks at 100).
 * POST /academics/exams/{examId}/scores/bulk?schoolId=…
 *
 * Idempotent on (correlationId, (examCourseId, enrollmentId) tuples).
 */
export async function createBulkExamScores(
  examId: string,
  schoolId: string,
  data: BulkExamScoreDto,
): Promise<BulkExamScoreResponseDto> {
  return apiPost<BulkExamScoreResponseDto>(
    `/academics/exams/${examId}/scores/bulk?schoolId=${encodeURIComponent(schoolId)}`,
    data,
  )
}

/**
 * Correct a saved score (B10, live): a new `rawScore`, its Theory/Practical
 * `componentScores`, or `notTaking`. Writable while the exam is scheduled or
 * in progress (else 409 `EXAM_NOT_SCHEDULED` / `EXAM_LOCKED`, see
 * `scoreErrorKey`). Σ `componentScores` must equal `rawScore`: a mismatch is
 * refused here, before anything is sent.
 * PATCH /academics/exams/{examId}/scores/{scoreId}?schoolId=…
 */
export async function updateExamScore(
  examId: string,
  schoolId: string,
  scoreId: string,
  data: UpdateExamScoreDto,
): Promise<ExamScoreResponseDto> {
  assertComponentSum(data)
  return apiPatch<ExamScoreResponseDto>(
    `/academics/exams/${examId}/scores/${scoreId}?schoolId=${encodeURIComponent(schoolId)}`,
    data,
  )
}

/**
 * Clear a saved score (B10, live): a wrong mark or a wrong "Not taking" goes
 * back to blank. 204 on success; the same 409s as the PATCH.
 * DELETE /academics/exams/{examId}/scores/{scoreId}?schoolId=…
 */
export async function deleteExamScore(examId: string, scoreId: string, schoolId: string): Promise<void> {
  await apiDelete<void>(`/academics/exams/${examId}/scores/${scoreId}?schoolId=${encodeURIComponent(schoolId)}`)
}

// ============================================================================
// RESULT CARDS (Ed-Fi ReportCard — generated when an exam closes)
// ============================================================================

export interface ResultCardListParams {
  examId?: string
  schoolId?: string
  enrollmentId?: string
  studentId?: string
  termId?: string
  status?: 'draft' | 'published'
  limit?: number
  cursor?: string
}

/**
 * List result cards. GET /academics/result-cards (scoped by examId here).
 */
export async function getResultCards(params: ResultCardListParams): Promise<ResultCardListResponseDto> {
  const queryParams: Record<string, unknown> = {}
  if (params.examId) queryParams.examId = params.examId
  if (params.schoolId) queryParams.schoolId = params.schoolId
  if (params.enrollmentId) queryParams.enrollmentId = params.enrollmentId
  if (params.studentId) queryParams.studentId = params.studentId
  if (params.termId) queryParams.termId = params.termId
  if (params.status) queryParams.status = params.status
  if (params.limit) queryParams.limit = params.limit
  if (params.cursor) queryParams.cursor = params.cursor
  return apiGet<ResultCardListResponseDto>('/academics/result-cards', queryParams)
}

/** One result card. GET /academics/result-cards/{cardId}?enrollmentId= (re-read before publishing, R31). */
export async function getResultCard(cardId: string, enrollmentId: string): Promise<ResultCardResponseDto> {
  return apiGet<ResultCardResponseDto>(`/academics/result-cards/${cardId}`, { enrollmentId })
}

/**
 * Update operator conduct. PATCH /academics/result-cards/{cardId}/conduct?enrollmentId=
 * `enrollmentId` is required (Invariant 3 — the entity is keyed by it).
 */
export async function updateResultCardConduct(
  cardId: string,
  enrollmentId: string,
  conduct: string,
): Promise<ResultCardResponseDto> {
  return apiPatch<ResultCardResponseDto>(
    `/academics/result-cards/${cardId}/conduct?enrollmentId=${encodeURIComponent(enrollmentId)}`,
    { conduct },
  )
}

/**
 * Update class-teacher remark. PATCH /academics/result-cards/{cardId}/remark?enrollmentId=
 */
export async function updateResultCardRemark(
  cardId: string,
  enrollmentId: string,
  classTeacherRemark: string,
): Promise<ResultCardResponseDto> {
  return apiPatch<ResultCardResponseDto>(
    `/academics/result-cards/${cardId}/remark?enrollmentId=${encodeURIComponent(enrollmentId)}`,
    { classTeacherRemark },
  )
}

/**
 * Publish a result card (terminal). PATCH /academics/result-cards/{cardId}/publish?enrollmentId=
 * A second publish returns 409 RESULT_ALREADY_PUBLISHED.
 */
export async function publishResultCard(
  cardId: string,
  enrollmentId: string,
  notes?: string,
): Promise<ResultCardResponseDto> {
  return apiPatch<ResultCardResponseDto>(
    `/academics/result-cards/${cardId}/publish?enrollmentId=${encodeURIComponent(enrollmentId)}`,
    notes ? { notes } : {},
  )
}

export interface PublishResultCardsResult {
  examId: string
  published: number
  alreadyPublished: number
  failed: Array<{ cardId: string; errorCode: string }>
}

/** Publish every draft card of an exam. POST /academics/result-cards?action=publish (edforge#1770, behind acadExamReads). */
export async function publishExamResultCards(schoolId: string, examId: string, notes?: string): Promise<PublishResultCardsResult> {
  return apiPost<PublishResultCardsResult>('/academics/result-cards?action=publish', { schoolId, examId, ...(notes ? { notes } : {}) })
}

// ============================================================================
// FAMILY (family-billing — sibling grouping under a primary contact)
// ============================================================================

import type {
  StudentFamily,
  FamilyResponse,
  FamilyMembersResponse,
  CreateFamilyDto,
  UpdateFamilyDto,
  AddFamilyMemberDto,
} from '@edforge/types'

export interface FamilyListParams {
  namePrefix?: string
  limit?: number
  cursor?: string
  /** NET-2 (#752): each family's member student ids in the list (`memberStudentIds`). */
  includeMembers?: boolean
}

/** A listed family; `memberStudentIds` is there when the list asked `includeMembers`. */
export type FamilyListItem = FamilyResponse & { memberStudentIds?: string[] }

export interface FamilyListResponse {
  items: FamilyListItem[]
  hasMore: boolean
  lastEvaluatedKey?: string
}

/**
 * Get the family (and siblings) a student belongs to.
 *
 * `schoolId` is REQUIRED by the backend (families.controller.ts throws
 * BadRequestException('Missing required parameter: schoolId') without it).
 * GET /academics/students/:studentId/family?schoolId=
 */
export async function getStudentFamily(
  studentId: string,
  schoolId: string,
): Promise<StudentFamily> {
  return apiGet<StudentFamily>(`/academics/students/${studentId}/family`, {
    schoolId,
  })
}

/**
 * List families for a school, optionally filtered by name prefix.
 * GET /academics/schools/:schoolId/families
 */
export async function listFamilies(
  schoolId: string,
  params?: FamilyListParams,
  signal?: AbortSignal,
): Promise<FamilyListResponse> {
  const queryParams: Record<string, unknown> = {}
  if (params?.namePrefix) queryParams.namePrefix = params.namePrefix
  if (params?.limit) queryParams.limit = params.limit
  if (params?.cursor) queryParams.cursor = params.cursor
  if (params?.includeMembers) queryParams.includeMembers = true
  return apiGet<FamilyListResponse>(
    `/academics/schools/${schoolId}/families`,
    queryParams,
    ...(signal ? ([{ signal }] as const) : ([] as const)),
  )
}

/**
 * Get the members (students) of a family.
 * GET /academics/schools/:schoolId/families/:familyId/members
 */
export async function getFamilyMembers(
  schoolId: string,
  familyId: string,
): Promise<FamilyMembersResponse> {
  return apiGet<FamilyMembersResponse>(
    `/academics/schools/${schoolId}/families/${familyId}/members`,
  )
}

/**
 * Create a family.
 * POST /academics/schools/:schoolId/families
 */
export async function createFamily(
  schoolId: string,
  data: CreateFamilyDto,
): Promise<FamilyResponse> {
  return apiPost<FamilyResponse>(
    `/academics/schools/${schoolId}/families`,
    data,
  )
}

/**
 * Update a family. PATCH /academics/schools/:schoolId/families/:familyId
 */
export async function updateFamily(
  schoolId: string,
  familyId: string,
  data: UpdateFamilyDto,
): Promise<FamilyResponse> {
  return apiPatch<FamilyResponse>(
    `/academics/schools/${schoolId}/families/${familyId}`,
    data,
  )
}

/**
 * Soft-delete (deactivate) a family.
 * DELETE /academics/schools/:schoolId/families/:familyId
 */
export async function deactivateFamily(
  schoolId: string,
  familyId: string,
): Promise<void> {
  return apiDelete(`/academics/schools/${schoolId}/families/${familyId}`)
}

/**
 * Add a student to a family.
 * POST /academics/schools/:schoolId/families/:familyId/members
 */
export async function addFamilyMember(
  schoolId: string,
  familyId: string,
  data: AddFamilyMemberDto,
): Promise<void> {
  return apiPost(
    `/academics/schools/${schoolId}/families/${familyId}/members`,
    data,
  )
}

/**
 * Remove a student from a family.
 * DELETE /academics/schools/:schoolId/families/:familyId/members/:studentId
 */
export async function removeFamilyMember(
  schoolId: string,
  familyId: string,
  studentId: string,
): Promise<void> {
  return apiDelete(
    `/academics/schools/${schoolId}/families/${familyId}/members/${studentId}`,
  )
}

/**
 * Households by guardian phone or name, child name, student number or family name.
 * GET /academics/schools/:schoolId/families/search
 */
export async function searchFamilies(schoolId: string, query: { q: string; limit?: number; cursor?: string }): Promise<FamilySearchPage> {
  return apiGet<FamilySearchPage>(`/academics/schools/${schoolId}/families/search`, query)
}

/** Sibling suggestions the school marked "not a family". GET /academics/schools/:schoolId/sibling-dismissals */
export async function getSiblingDismissals(schoolId: string): Promise<SiblingDismissalList> {
  return apiGet<SiblingDismissalList>(`/academics/schools/${schoolId}/sibling-dismissals`)
}

/** Mark a sibling suggestion "not a family"; repeating it keeps the first. POST /academics/schools/:schoolId/sibling-dismissals */
export async function dismissSiblingSuggestion(schoolId: string, studentIds: string[]): Promise<SiblingDismissal> {
  return apiPost<SiblingDismissal>(`/academics/schools/${schoolId}/sibling-dismissals`, { studentIds })
}

// ============================================================================
// EXPORTED SERVICE OBJECT
// ============================================================================

export const academicsService = {
  getExams,
  getExam,
  getExamPattern,
  createExam,
  updateExam,
  transitionExamStatus,
  getExamCourses,
  createExamCourse,
  updateExamCourse,
  deleteExamCourse,
  getExamScores,
  createExamScore,
  createBulkExamScores,
  updateExamScore,
  deleteExamScore,
  getResultCards,
  updateResultCardConduct,
  updateResultCardRemark,
  publishResultCard,
  // Student CRUD
  getStudents,
  getStudent,
  getStudentProfile,
  createStudent,
  updateStudent,
  deleteStudent,
  // Enrollment
  createEnrollment,
  getEnrollments,
  getEnrollmentSummary,
  withdrawStudent,
  transferStudent,
  markNoShow,
  closeAcademicYearEnrollments,
  getEnrollmentExportUrl,
  // Course CRUD
  getCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourse,
  // Section CRUD
  getSections,
  getSection,
  createSection,
  updateSection,
  deleteSection,
  // Section Roster
  getSectionRoster,
  enrollStudentInSection,
  removeStudentFromSection,
  // Course Offerings
  getCourseOfferings,
  getCourseOffering,
  createCourseOffering,
  updateCourseOffering,
  deleteCourseOffering,
  // De-duplication (Sprint 4)
  checkDuplicateStudents,
  // Generic import
  previewStudentImport,
  importStudents,
  startStudentImport,
  // Cross-service (Identity)
  getClassPeriods,
  getLocations,
  // Attendance
  getAttendanceSummary,
  getStudentAttendance,
  getStudentAttendanceSummary,
  // Grading Policies
  getGradingPolicies,
  getGradingPolicy,
  createGradingPolicy,
  updateGradingPolicy,
  // Grades
  recordGrade,
  recordBulkGrades,
  getSectionGrades,
  getStudentGrades,
  finalizeGrade,
  // Calendar Date (Sprint 5)
  getCalendarDate,
  // Attendance Trend & Alerts (Sprint 5)
  getAttendanceTrend,
  getAttendanceAlerts,
  // Portal Access
  createStudentAccount,
  repairGuardianLink,
  // Family (family-billing)
  getStudentFamily,
  listFamilies,
  getFamilyMembers,
  createFamily,
  updateFamily,
  deactivateFamily,
  addFamilyMember,
  removeFamilyMember,
  // Classwork (Sprint 3B)
  getClassworkItems,
  createClassworkItem,
  updateClassworkItem,
  deleteClassworkItem,
  createClassworkTopic,
  updateClassworkTopic,
  deleteClassworkTopic,
  reorderClassworkItems,
}

// ============================================================================
// PROMOTION RULES
// ============================================================================

import type { PromotionRuleResponseDto, CreatePromotionRuleDto, UpdatePromotionRuleDto } from '@aibrains/shared-types'
import type { AttendanceBreakdownsDto, SectionsSummaryQueryDto, SectionsSummaryResponseDto } from '@aibrains/shared-types'

export type PromotionRule = PromotionRuleResponseDto

/**
 * The school's active rules, one per grade at most. Without `gradeLevel` the
 * server returns what exists and seeds nothing.
 * GET /academics/promotion-rules?schoolId=
 */
export async function listPromotionRules(schoolId: string): Promise<PromotionRule[]> {
  return apiGet<PromotionRule[]>('/academics/promotion-rules', { schoolId })
}

/** POST /academics/promotion-rules — 409 when the grade already has an active rule. */
export async function createPromotionRule(body: CreatePromotionRuleDto): Promise<PromotionRule> {
  return apiPost<PromotionRule>('/academics/promotion-rules', body)
}

/** PATCH /academics/promotion-rules/:ruleId?schoolId= */
export async function updatePromotionRule(ruleId: string, schoolId: string, body: UpdatePromotionRuleDto): Promise<PromotionRule> {
  return apiPatch<PromotionRule>(`/academics/promotion-rules/${ruleId}?schoolId=${schoolId}`, body)
}

/** DELETE /academics/promotion-rules/:ruleId?schoolId= — the grade goes back to the default. */
export async function deletePromotionRule(ruleId: string, schoolId: string): Promise<void> {
  return apiDelete<void>(`/academics/promotion-rules/${ruleId}?schoolId=${schoolId}`)
}

// ============================================================================
// SCHOOLS AND ENROLLMENT HISTORY
// ============================================================================

export interface TenantSchool {
  schoolId: string
  name: string
}

/** The account's schools, each once. GET /schools */
export async function listTenantSchools(): Promise<TenantSchool[]> {
  const response = await apiGet<{ items?: Array<{ schoolId: string; name: string }> }>('/schools')
  const byId = new Map<string, TenantSchool>()
  for (const s of response.items ?? []) if (!byId.has(s.schoolId)) byId.set(s.schoolId, { schoolId: s.schoolId, name: s.name })
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** One enrollment of a student at a school for a year, as the server projects it. */
export interface StudentSchoolAssociation {
  studentSchoolAssociationId: string
  schoolId: string
  schoolYearId: string
  schoolYear?: { schoolYear: number; schoolYearDescription: string }
  entryDate: string
  entryGradeLevelDescriptor?: string
  entryTypeDescriptor?: string
  exitWithdrawDate?: string
  exitWithdrawTypeDescriptor?: string
  primarySchool: boolean
}

/**
 * Every enrollment of a student, every year, within the caller's data scope.
 * GET /academics/students/:studentId/student-school-associations?schoolId=
 */
export async function getStudentSchoolAssociations(studentId: string, schoolId: string): Promise<StudentSchoolAssociation[]> {
  const response = await apiGet<{ items: StudentSchoolAssociation[] }>(`/academics/students/${studentId}/student-school-associations`, { schoolId })
  return response.items ?? []
}
