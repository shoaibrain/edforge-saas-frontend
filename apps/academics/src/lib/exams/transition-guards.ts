/**
 * Server guards on two exam steps (#1608, register EXM-1 and EXM-2):
 *
 * - Closing an In progress exam before its last day (the school's today is
 *   before `endDate`) needs `overrideReason`, 10–500 characters; it is
 *   audited. Without it the server answers 409 EXAM_CLOSE_BEFORE_END_DATE.
 * - Publishing while result cards lack the class teacher's remark or conduct
 *   needs `acknowledgeIncompleteRemarks: true`; without it the server answers
 *   409 EXAM_PUBLISH_INCOMPLETE_REMARKS { missingRemarksCount }.
 */
import type { ExamResponseDto, ResultCardResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'

export const OVERRIDE_REASON_MIN = 10
export const OVERRIDE_REASON_MAX = 500

export const CLOSE_BEFORE_END_DATE = 'EXAM_CLOSE_BEFORE_END_DATE'
export const PUBLISH_INCOMPLETE_REMARKS = 'EXAM_PUBLISH_INCOMPLETE_REMARKS'
export const EXAM_MARKS_MISSING = 'EXAM_MARKS_MISSING'

/** Whether closing now is an early close: In progress and the school's today is before the last exam day. */
export function closesEarly(exam: Pick<ExamResponseDto, 'status' | 'endDate'>, today: string): boolean {
  return exam.status === 'in_progress' && !!exam.endDate && today < exam.endDate.slice(0, 10)
}

/** What is wrong with a typed reason, measured as the server does (trimmed). */
export function overrideReasonProblem(reason: string): 'short' | 'long' | null {
  const n = reason.trim().length
  if (n < OVERRIDE_REASON_MIN) return 'short'
  if (n > OVERRIDE_REASON_MAX) return 'long'
  return null
}

export type TransitionRefusal =
  | { kind: 'closeEarly' }
  | { kind: 'incompleteRemarks'; missing: number | null }
  | { kind: 'missingMarks'; marksLeft: number | null }

function countFrom(payload: Record<string, unknown>, key: string): number | null {
  const nested = [payload, payload.details, payload.meta, payload.params].find(
    (o) => o && typeof o === 'object' && typeof (o as Record<string, unknown>)[key] === 'number',
  ) as Record<string, unknown> | undefined
  return nested ? (nested[key] as number) : null
}

/** The guard a 409 names, or null for any other error. */
export function transitionRefusal(error: unknown): TransitionRefusal | null {
  const e = readApiError(error)
  if (e.status !== 409) return null
  if (e.code === CLOSE_BEFORE_END_DATE) return { kind: 'closeEarly' }
  if (e.code === PUBLISH_INCOMPLETE_REMARKS) return { kind: 'incompleteRemarks', missing: countFrom(e.payload, 'missingRemarksCount') }
  if (e.code === EXAM_MARKS_MISSING) return { kind: 'missingMarks', marksLeft: countFrom(e.payload, 'marksLeft') }
  return null
}

const blank = (s: string | null | undefined) => !s || s.trim() === ''

/** Cards with no class teacher's remark or no conduct: what publishing would lock blank. */
export function missingRemarks(cards: ReadonlyArray<Pick<ResultCardResponseDto, 'classTeacherRemark' | 'conduct'>>): number {
  return cards.filter((c) => blank(c.classTeacherRemark) || blank(c.conduct)).length
}
