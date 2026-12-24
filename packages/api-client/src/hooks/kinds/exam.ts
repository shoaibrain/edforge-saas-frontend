/** Exam: the exam, the papers in it, and how far the scores have come. */
import type {
  CreateExamDto,
  ExamCourseListResponseDto,
  ExamListResponseDto,
  ExamResponseDto,
  ExamStatus,
  ExamStatusTransitionDto,
  ExamSummaryResponseDto,
  UpdateExamDto,
} from '@aibrains/shared-types'
import { apiGet, apiPatch, apiPost } from '../../index'
import { given, metaFor, seg, useKindPages, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'

const BASE = '/academics/exams'
const quiet = metaFor()

export interface ExamListQuery {
  academicYearId?: string
  termId?: string
  status?: ExamStatus
  limit?: number
}

export const examKindKeys = {
  list: (schoolId: Id, query: ExamListQuery, role?: string) => ['exams', 'pages', schoolId, query, role ?? null] as const,
  record: (schoolId: Id, examId: Id, part: 'exam' | 'summary' | 'papers', role?: string) => ['exams', 'record', schoolId, examId, part, role ?? null] as const,
}

const touched = [['exams'], ['approvals-inbox']]
const examPath = (examId: Id, rest = '') => `${BASE}/${seg(examId ?? '')}${rest}`

export function useExamList(schoolId: Id, query: ExamListQuery = {}, { canRead, role }: Access = {}) {
  return useKindPages({
    queryKey: examKindKeys.list(schoolId, query, role),
    fetch: (cursor) => apiGet<ExamListResponseDto>(BASE, given({ schoolId, ...query, cursor }), metaFor(role)),
    ready: !!schoolId, canRead,
  })
}

export function useExamRecord(schoolId: Id, examId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: examKindKeys.record(schoolId, examId, 'exam', role),
    fetch: () => apiGet<ExamResponseDto>(examPath(examId), { schoolId }, metaFor(role)),
    ready: !!schoolId && !!examId, canRead,
  })
}

/** Scores entered and still due, for the whole school or, for a teacher, their own papers (`scope`). */
export function useExamProgress(schoolId: Id, examId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: examKindKeys.record(schoolId, examId, 'summary'),
    fetch: () => apiGet<ExamSummaryResponseDto>(examPath(examId), { schoolId, view: 'summary' }, quiet),
    ready: !!schoolId && !!examId, canRead,
  })
}

/** The papers in an exam: which course, which day, which room. */
export function useExamPapers(schoolId: Id, examId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: examKindKeys.record(schoolId, examId, 'papers', role),
    fetch: () => apiGet<ExamCourseListResponseDto>(examPath(examId, '/courses'), { schoolId }, metaFor(role)),
    ready: !!schoolId && !!examId, canRead,
  })
}

/** The exam schedule as a PDF on the school's letterhead. Show its button only while the school has `acadExamRoutinePdf`. */
export function usePrintExamSchedule(schoolId: Id) {
  return useKindWrite(
    (examId: string) => apiGet<Blob>(examPath(examId, '/routine.pdf'), { schoolId }, { ...quiet, responseType: 'blob', headers: { Accept: 'application/pdf' } }),
    [],
  )
}

type ExamRef = { examId: string }

export function useCreateExam() {
  return useKindWrite((body: CreateExamDto) => apiPost<ExamResponseDto>(BASE, body, quiet), touched)
}

export function useSaveExam(schoolId: Id) {
  return useKindWrite(({ examId, ...body }: UpdateExamDto & ExamRef) => apiPatch<ExamResponseDto>(withSchool(examPath(examId), schoolId ?? ''), body, quiet), touched)
}

/** Schedules, closes, publishes or cancels an exam: one write, told the state to move to. */
export function useMoveExam(schoolId: Id) {
  return useKindWrite(({ examId, ...body }: ExamStatusTransitionDto & ExamRef) => apiPatch<ExamResponseDto>(withSchool(examPath(examId, '/status'), schoolId ?? ''), body, quiet), [...touched, ['exam-scores']])
}
