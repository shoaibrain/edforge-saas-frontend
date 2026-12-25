/**
 * Score: one student's result on one paper of an exam, and the score sheet it
 * is on. A sheet is one paper, classroom and part, and moves from entering to
 * submitted, checked and locked. Each sheet says what the reader may do to it
 * (`allowed`): offer only that. Sheets come with `acadScoreSheets`; while it is
 * on, send each score's `version` back as `expectedVersion` when saving it.
 */
import type {
  BulkExamScoreDto,
  BulkExamScoreResponseDto,
  CreateScoreChangeRequestDto,
  DecideScoreChangeRequestDto,
  ExamScoreHistoryResponseDto,
  ExamScoreListResponseDto,
  ExamScoreResponseDto,
  ScoreChangeRequestListResponseDto,
  ScoreChangeRequestResponseDto,
  ScoreChangeRequestStatus,
  ScoreSheetAction,
  ScoreSheetListResponseDto,
  ScoreSheetResponseDto,
  ScoreSheetTransitionDto,
  UpdateExamScoreDto,
} from '@aibrains/shared-types'
import { useQueries } from '@tanstack/react-query'
import { apiGet, apiPatch, apiPost } from '../../index'
import { FRESH_MS, asStaff, given, seg, useKindPages, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'

export interface ScoreListQuery {
  examCourseId?: string
  enrollmentId?: string
  limit?: number
}

export interface ScoreChangeQuery {
  status?: ScoreChangeRequestStatus
  examCourseId?: string
}

export const scoreKindKeys = {
  list: (schoolId: Id, examId: Id, query: ScoreListQuery) => ['exam-scores', 'pages', schoolId, examId, query] as const,
  sheets: (schoolId: Id, examId: Id, examCourseId?: string) => ['exam-scores', 'sheets', schoolId, examId, examCourseId ?? null] as const,
  changes: (schoolId: Id, examId: Id, query: ScoreChangeQuery) => ['exam-scores', 'changes', schoolId, examId, query] as const,
  history: (schoolId: Id, examId: Id, scoreId: Id) => ['exam-scores', 'history', schoolId, examId, scoreId] as const,
}

const touched = [['exam-scores'], ['exams']]
const examPath = (examId: Id, rest: string) => `/academics/exams/${seg(examId ?? '')}/${rest}`
const scoresPath = (examId: Id) => examPath(examId, 'scores')
const SHEETS = 'acadScoreSheets'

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

/** An exam's sheets, with each one's progress, state and history; one paper's with `examCourseId`. */
export function useExamScoreSheets(schoolId: Id, examId: Id, { examCourseId, canRead }: Access & { examCourseId?: string } = {}) {
  return useKindRead({
    queryKey: scoreKindKeys.sheets(schoolId, examId, examCourseId),
    fetch: () => apiGet<ScoreSheetListResponseDto>(examPath(examId, 'score-sheets'), given({ schoolId, examCourseId }), asStaff),
    ready: !!schoolId && !!examId, feature: SHEETS, canRead,
  })
}

/** Submits, returns, checks or locks a sheet. A return needs a `note`; a submit with scores missing needs `acknowledgeMissing`. */
export function useMoveScoreSheet(schoolId: Id, examId: Id) {
  return useKindWrite(
    ({ action, ...body }: ScoreSheetTransitionDto & { action: ScoreSheetAction }) => apiPost<ScoreSheetResponseDto>(withSchool(examPath(examId, `score-sheets/${action}`), schoolId ?? ''), body, asStaff),
    touched,
  )
}

/** Changes asked for on checked sheets. */
export function useScoreChanges(schoolId: Id, examId: Id, { canRead, ...query }: Access & ScoreChangeQuery = {}) {
  return useKindRead({
    queryKey: scoreKindKeys.changes(schoolId, examId, query),
    fetch: () => apiGet<ScoreChangeRequestListResponseDto>(examPath(examId, 'score-change-requests'), given({ schoolId, ...query }), asStaff),
    ready: !!schoolId && !!examId, feature: SHEETS, canRead,
  })
}

/** Asks for a new score on a checked sheet. It changes nothing until someone approves it. */
export function useRequestScoreChange(schoolId: Id, examId: Id) {
  return useKindWrite((body: CreateScoreChangeRequestDto) => apiPost<ScoreChangeRequestResponseDto>(withSchool(examPath(examId, 'score-change-requests'), schoolId ?? ''), body, asStaff), touched)
}

/** Approves or rejects a change, at the version read. A rejection needs a `note`. */
export function useDecideScoreChange(schoolId: Id, examId: Id) {
  return useKindWrite(
    ({ requestId, decision, ...body }: DecideScoreChangeRequestDto & { requestId: string; decision: 'approve' | 'reject' }) =>
      apiPost<ScoreChangeRequestResponseDto>(withSchool(examPath(examId, `score-change-requests/${seg(requestId)}/${decision}`), schoolId ?? ''), body, asStaff),
    touched,
  )
}

/** Every value one score has had, oldest first. */
export function useScoreHistory(schoolId: Id, examId: Id, scoreId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: scoreKindKeys.history(schoolId, examId, scoreId),
    fetch: () => apiGet<ExamScoreHistoryResponseDto>(examPath(examId, `scores/${seg(scoreId ?? '')}/history`), { schoolId }, asStaff),
    ready: !!schoolId && !!examId && !!scoreId, feature: SHEETS, canRead,
  })
}

/** The score sheets of several exams; an exam that hasn't answered, or couldn't be read, is left out. The caller checks the switch. */
export function useScoreSheets(schoolId: Id, examIds: readonly string[]): ScoreSheetListResponseDto[] {
  return useQueries({
    queries: examIds.map((examId) => ({
      queryKey: ['exam-scores', 'sheets', schoolId, examId],
      queryFn: () => apiGet<ScoreSheetListResponseDto>(`/academics/exams/${seg(examId)}/score-sheets`, { schoolId }, asStaff),
      enabled: !!schoolId,
      staleTime: FRESH_MS,
    })),
    combine: (results) => results.flatMap((r) => (r.data ? [r.data] : [])),
  })
}
