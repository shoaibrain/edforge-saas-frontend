/** Score: one student's result on one paper of an exam. */
import type { BulkExamScoreDto, BulkExamScoreResponseDto, ExamScoreListResponseDto, ExamScoreResponseDto, UpdateExamScoreDto } from '@aibrains/shared-types'
import { useQueries } from '@tanstack/react-query'
import { apiGet, apiPatch, apiPost } from '../../index'
import type { ScoreSheetList } from './unpublished'
import { FRESH_MS, asStaff, given, seg, useKindPages, useKindWrite, withSchool, type Access, type Id } from './read'

export interface ScoreListQuery {
  examCourseId?: string
  enrollmentId?: string
  limit?: number
}

export const scoreKindKeys = {
  list: (schoolId: Id, examId: Id, query: ScoreListQuery) => ['exam-scores', 'pages', schoolId, examId, query] as const,
}

const touched = [['exam-scores'], ['exams']]
const scoresPath = (examId: Id) => `/academics/exams/${seg(examId ?? '')}/scores`

/** The scores on one paper, or all of one student's in the exam. */
export function useScores(schoolId: Id, examId: Id, query: ScoreListQuery, { canRead }: Access = {}) {
  return useKindPages({
    queryKey: scoreKindKeys.list(schoolId, examId, query),
    fetch: (cursor) => apiGet<ExamScoreListResponseDto>(scoresPath(examId), given({ schoolId, ...query, cursor }), asStaff),
    ready: !!schoolId && !!examId && !!(query.examCourseId || query.enrollmentId), canRead,
  })
}

/** Saves a paper's scores together. The answer names each row that was not saved. */
export function useSaveScores(schoolId: Id, examId: Id) {
  return useKindWrite((body: BulkExamScoreDto) => apiPost<BulkExamScoreResponseDto>(withSchool(`${scoresPath(examId)}/bulk`, schoolId ?? ''), body, asStaff), touched)
}

export function useCorrectScore(schoolId: Id, examId: Id) {
  return useKindWrite(({ scoreId, ...body }: UpdateExamScoreDto & { scoreId: string }) => apiPatch<ExamScoreResponseDto>(withSchool(`${scoresPath(examId)}/${seg(scoreId)}`, schoolId ?? ''), body, asStaff), touched)
}

/** The score sheets of several exams; an exam that hasn't answered, or couldn't be read, is left out. The caller checks the switch. */
export function useScoreSheets(schoolId: Id, examIds: readonly string[]): ScoreSheetList[] {
  return useQueries({
    queries: examIds.map((examId) => ({
      queryKey: ['exam-scores', 'sheets', schoolId, examId],
      queryFn: () => apiGet<ScoreSheetList>(`/academics/exams/${seg(examId)}/score-sheets`, { schoolId }, asStaff),
      enabled: !!schoolId,
      staleTime: FRESH_MS,
    })),
    combine: (results) => results.flatMap((r) => (r.data ? [r.data] : [])),
  })
}
