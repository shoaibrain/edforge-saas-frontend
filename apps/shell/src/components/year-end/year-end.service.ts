/**
 * The year-end writes and reads the Close the year flow makes: promotion
 * suggestions per grade, the promotion commit, and the closing of the year's
 * open enrollments.
 */
import type { PromotionDecision } from '@aibrains/shared-types'
import { apiGet, apiPost } from '@/lib/api'

// The wire shapes as the deployed academics service sends them; the
// published shared-types this app pins predates `endedEnrollments` and
// `attendance_unavailable`.
export type RetentionReason = 'subject_failure' | 'attendance_failure' | 'subjects_required_missing' | 'below_pass_mark' | 'no_terminal_card' | 'attendance_unavailable'

export interface EvaluationResult {
  enrollmentId: string
  studentId: string
  studentName?: string
  eligible: boolean
  suggestedDecision: PromotionDecision
  retainedReasons: RetentionReason[]
  details: {
    overallPassedSubjects: number
    overallFailedSubjects: number
    failedSubjectIds: string[]
    attendancePct: number | null
    passingThresholdPct: number
    minAttendancePct: number
  }
}

export interface EvaluationResponse {
  fromAyId: string
  targetAyId: string
  gradeLevel: string
  schoolId: string
  evaluatedCount: number
  results: EvaluationResult[]
  missingEnrollmentIds?: string[]
  /** Associations that already ended; the commit refuses them, so they take no decision. */
  endedEnrollments?: { enrollmentId: string; studentId: string; studentName?: string; status: string; reason: string }[]
}

export interface CommitDecision {
  enrollmentId: string
  decision: PromotionDecision
  targetGradeLevel?: string
}

export interface CommitResponse {
  fromAyId: string
  targetAyId: string
  schoolId: string
  committedCount: number
  chunksTotal: number
  chunksSucceeded: number
  failures?: { enrollmentId: string; reason: string }[]
}

/**
 * Suggestions for every enrollment of a grade in the year being closed, with
 * the reasons. Read-only, although the server takes it as a POST.
 * POST /academics/schools/:schoolId/academic-years/:fromAyId/promote-from?targetAyId=&gradeLevel=
 */
export function evaluatePromotion(schoolId: string, fromYearId: string, targetYearId: string, gradeLevel: string): Promise<EvaluationResponse> {
  const query = new URLSearchParams({ targetAyId: targetYearId, gradeLevel })
  return apiPost<EvaluationResponse>(`/academics/schools/${schoolId}/academic-years/${fromYearId}/promote-from?${query}`, {})
}

/**
 * Applies the decisions. Each one is written once; refused ones come back in
 * `failures` with the reason.
 * POST /academics/schools/:schoolId/academic-years/:fromAyId/promote-from/:targetAyId/commit
 */
export function commitPromotion(schoolId: string, fromYearId: string, targetYearId: string, decisions: CommitDecision[]): Promise<CommitResponse> {
  return apiPost<CommitResponse>(`/academics/schools/${schoolId}/academic-years/${fromYearId}/promote-from/${targetYearId}/commit`, { decisions })
}

/** The grades the school runs, as the school record lists them. GET /schools/:schoolId */
export async function getSchoolGrades(schoolId: string): Promise<string[]> {
  const school = await apiGet<{ enabledGradeLevels?: unknown[] }>(`/schools/${schoolId}`)
  return Array.isArray(school.enabledGradeLevels) ? school.enabledGradeLevels.map(String) : []
}

export interface CloseYearResult {
  closed: number
  alreadyClosed: number
  errors: number
}

/**
 * Ends every enrollment still open in the year on its last day. A second run
 * skips the ones already closed, so it is how errors are retried.
 * POST /academics/schools/:schoolId/years/:yearId/enrollments/close-year
 */
export function closeYearEnrollments(schoolId: string, yearId: string, lastDayOfSchool: string): Promise<CloseYearResult> {
  return apiPost<CloseYearResult>(`/academics/schools/${schoolId}/years/${yearId}/enrollments/close-year`, { lastDayOfSchool })
}
