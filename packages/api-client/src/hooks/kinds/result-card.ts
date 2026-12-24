/**
 * Result card: one student's results in one exam, subject by subject. The
 * server makes a card from the scores when the exam closes. Only school
 * leaders may read cards there: everyone else reads term grades
 * (`useStudentGrades`), which carry no class average.
 */
import type {
  BulkPublishResultCardsDto,
  BulkPublishResultCardsResponseDto,
  ResultCardListResponseDto,
  ResultCardResponseDto,
  ResultCardStatus,
  UpdateResultCardConductDto,
  UpdateResultCardRemarkDto,
} from '@aibrains/shared-types'
import { apiGet, apiPatch, apiPost } from '../../index'
import { asStaff, given, seg, useKindPages, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'

const BASE = '/academics/result-cards'

/** One exam's cards, or one student's in every exam of the year. The server needs one of the two to answer whole pages. */
export interface ResultCardQuery {
  examId?: Id
  enrollmentId?: Id
  status?: ResultCardStatus
  limit?: number
}

export const resultCardKeys = {
  list: (schoolId: Id, query: ResultCardQuery) => ['result-cards', 'pages', schoolId, query] as const,
  record: (schoolId: Id, cardId: Id) => ['result-cards', 'record', schoolId, cardId] as const,
}

const touched = [['result-cards'], ['exams'], ['approvals-inbox']]

export function useResultCards(schoolId: Id, query: ResultCardQuery, { canRead }: Access = {}) {
  return useKindPages({
    queryKey: resultCardKeys.list(schoolId, query),
    fetch: (cursor) => apiGet<ResultCardListResponseDto>(BASE, given({ schoolId, ...query, cursor }), asStaff),
    ready: !!schoolId && !!(query.examId || query.enrollmentId), canRead,
  })
}

/** A card is kept under its enrollment, so the server asks for both ids. */
export interface CardRef {
  cardId: string
  enrollmentId: string
}

const cardPath = (schoolId: Id, { cardId, enrollmentId }: CardRef, part: string) => `${withSchool(`${BASE}/${seg(cardId)}${part}`, schoolId ?? '')}&enrollmentId=${seg(enrollmentId)}`

export function useResultCard(schoolId: Id, { cardId, enrollmentId }: { cardId: Id; enrollmentId: Id }, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: resultCardKeys.record(schoolId, cardId),
    fetch: () => apiGet<ResultCardResponseDto>(`${BASE}/${seg(cardId ?? '')}`, { schoolId, enrollmentId }, asStaff),
    ready: !!schoolId && !!cardId && !!enrollmentId, canRead,
  })
}

/** Conduct and the homeroom teacher's remark, until the card is published. */
export function useSaveConduct(schoolId: Id) {
  return useKindWrite(({ cardId, enrollmentId, ...body }: UpdateResultCardConductDto & CardRef) => apiPatch<ResultCardResponseDto>(cardPath(schoolId, { cardId, enrollmentId }, '/conduct'), body, asStaff), touched)
}

export function useSaveRemark(schoolId: Id) {
  return useKindWrite(({ cardId, enrollmentId, ...body }: UpdateResultCardRemarkDto & CardRef) => apiPatch<ResultCardResponseDto>(cardPath(schoolId, { cardId, enrollmentId }, '/remark'), body, asStaff), touched)
}

/** Publishes every draft card of one exam. There is no way back; the answer names each card that was not published. */
export function usePublishResults(schoolId: Id) {
  return useKindWrite((body: Omit<BulkPublishResultCardsDto, 'schoolId'>) => apiPost<BulkPublishResultCardsResponseDto>(`${withSchool(BASE, schoolId ?? '')}&action=publish`, { schoolId, ...body }, asStaff), touched)
}
