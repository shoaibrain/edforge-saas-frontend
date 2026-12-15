/**
 * Mark correction (A2, B10): what a score PATCH or DELETE may be refused for,
 * as a plain inline line on the sheet.
 *
 * Scores are writable only while the exam is scheduled or in progress: a draft
 * answers 409 `EXAM_NOT_SCHEDULED`, a closed or published exam 409
 * `EXAM_LOCKED`. Σ `componentScores` must equal `rawScore`; that one is
 * caught here, before the request (`COMPONENT_SUM_MISMATCH`).
 */
import { readApiError } from '@edforge/api-client/errors'

export const COMPONENT_SUM_MISMATCH = 'COMPONENT_SUM_MISMATCH'

/** Thrown before a PATCH whose Theory/Practical parts do not add up to the mark. */
export class ComponentSumError extends Error {
  readonly code = COMPONENT_SUM_MISMATCH
  constructor(
    readonly rawScore: number,
    readonly sum: number,
  ) {
    super(`componentScores add up to ${sum}, not ${rawScore}`)
    this.name = 'ComponentSumError'
  }
}

/** The parts' total, rounded to two places so 12.1 + 7.9 is 20. */
export function componentSum(parts: Record<string, number>): number {
  return Math.round(Object.values(parts).reduce((a, n) => a + n, 0) * 100) / 100
}

/** Refuses a body whose componentScores do not add up to its rawScore. */
export function assertComponentSum(body: { rawScore?: number; componentScores?: Record<string, number> }): void {
  if (!body.componentScores) return
  const sum = componentSum(body.componentScores)
  if (body.rawScore === undefined || Math.abs(sum - body.rawScore) > 0.001) throw new ComponentSumError(body.rawScore ?? Number.NaN, sum)
}

const KNOWN = ['EXAM_NOT_SCHEDULED', 'EXAM_LOCKED', COMPONENT_SUM_MISMATCH, 'SCORE_STUDENT_NOT_IN_EXAM_GRADE'] as const
export type ScoreErrorCode = (typeof KNOWN)[number]

/**
 * The i18n key (under `examModule.marks.correct.errors`) for a refused
 * correction, or null for anything else (the caller shows the server's
 * message through the shared envelope).
 */
export function scoreErrorKey(err: unknown): ScoreErrorCode | null {
  if (err instanceof ComponentSumError) return COMPONENT_SUM_MISMATCH
  const code = readApiError(err).code
  return (KNOWN as readonly string[]).includes(code ?? '') ? (code as ScoreErrorCode) : null
}
