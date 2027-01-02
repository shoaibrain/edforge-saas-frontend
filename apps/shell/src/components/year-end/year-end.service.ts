/**
 * The year-end writes and reads the Close the year flow makes: promotion
 * suggestions per grade, the promotion commit, and the closing of the year's
 * open enrollments.
 */
import type { PromotionCommitDecisionDto, PromotionCommitResponseDto, PromotionEvaluationResponseDto, PromotionEvaluationResult } from '@aibrains/shared-types'
import { apiGet, apiPost } from '@/lib/api'

/** `below_pass_mark` is newer than the published package (edforge#2899). */
export type RetentionReason = PromotionEvaluationResult['retainedReasons'][number] | 'below_pass_mark'
export type EvaluationResult = Omit<PromotionEvaluationResult, 'retainedReasons'> & { retainedReasons: RetentionReason[] }
type Evaluation = Omit<PromotionEvaluationResponseDto, 'results'> & { results: EvaluationResult[] }
export type { Evaluation as EvaluationResponse, PromotionCommitDecisionDto as CommitDecision, PromotionCommitResponseDto as CommitResponse }

/**
 * Suggestions for every enrollment of a grade in the year being closed, with
 * the reasons. Read-only, although the server takes it as a POST.
 * POST /academics/schools/:schoolId/academic-years/:fromAyId/promote-from?targetAyId=&gradeLevel=
 */
export function evaluatePromotion(schoolId: string, fromYearId: string, targetYearId: string, gradeLevel: string): Promise<Evaluation> {
  const query = new URLSearchParams({ targetAyId: targetYearId, gradeLevel })
  return apiPost<Evaluation>(`/academics/schools/${schoolId}/academic-years/${fromYearId}/promote-from?${query}`, {})
}

/**
 * Applies the decisions. Each one is written once; refused ones come back in
 * `failures` with the reason.
 * POST /academics/schools/:schoolId/academic-years/:fromAyId/promote-from/:targetAyId/commit
 */
export function commitPromotion(schoolId: string, fromYearId: string, targetYearId: string, decisions: PromotionCommitDecisionDto[]): Promise<PromotionCommitResponseDto> {
  return apiPost<PromotionCommitResponseDto>(`/academics/schools/${schoolId}/academic-years/${fromYearId}/promote-from/${targetYearId}/commit`, { decisions })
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
