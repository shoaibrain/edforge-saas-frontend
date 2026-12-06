/**
 * A2 (S1-05, #810): correcting a saved score. DELETE clears it; PATCH changes
 * its mark and Theory/Practical parts. Both carry `?schoolId=` (every scores
 * route needs it), and a PATCH whose parts do not add up is refused before it
 * is sent.
 */
import { AxiosError, type AxiosResponse } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({
  api: {},
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn().mockResolvedValue({ examScoreId: 'sc-1' }),
  apiDelete: vi.fn().mockResolvedValue(undefined),
}))

import { apiDelete, apiPatch } from '../../lib/api'
import { deleteExamScore, updateExamScore } from '../academics.service'
import { ComponentSumError, componentSum, scoreErrorKey } from '../../lib/exams/score-errors'

const del = apiDelete as unknown as ReturnType<typeof vi.fn>
const patch = apiPatch as unknown as ReturnType<typeof vi.fn>

const refusal = (code: string) =>
  new AxiosError('Conflict', '409', undefined, undefined, { status: 409, data: { statusCode: 409, code, message: code } } as AxiosResponse)

describe('exam score correction (B10)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('deleteExamScore → DELETE /academics/exams/:examId/scores/:scoreId?schoolId=', async () => {
    await deleteExamScore('ex-1', 'sc-1', 'sch 1')
    expect(del).toHaveBeenCalledWith('/academics/exams/ex-1/scores/sc-1?schoolId=sch%201')
  })

  it('updateExamScore → PATCH with rawScore and componentScores', async () => {
    await updateExamScore('ex-1', 'sch-1', 'sc-1', { rawScore: 72, componentScores: { TH: 50, PR: 22 } })
    expect(patch).toHaveBeenCalledWith('/academics/exams/ex-1/scores/sc-1?schoolId=sch-1', { rawScore: 72, componentScores: { TH: 50, PR: 22 } })
  })

  it('a single-part mark sends rawScore only', async () => {
    await updateExamScore('ex-1', 'sch-1', 'sc-1', { rawScore: 41 })
    expect(patch).toHaveBeenCalledWith('/academics/exams/ex-1/scores/sc-1?schoolId=sch-1', { rawScore: 41 })
  })

  it('refuses parts that do not add up to the mark, before sending', async () => {
    await expect(updateExamScore('ex-1', 'sch-1', 'sc-1', { rawScore: 70, componentScores: { TH: 50, PR: 22 } })).rejects.toBeInstanceOf(ComponentSumError)
    await expect(updateExamScore('ex-1', 'sch-1', 'sc-1', { componentScores: { TH: 50 } })).rejects.toBeInstanceOf(ComponentSumError)
    expect(patch).not.toHaveBeenCalled()
  })

  it('adds decimal parts without float noise', () => {
    expect(componentSum({ TH: 12.1, PR: 7.9 })).toBe(20)
  })

  it('names the refusals the sheet explains inline, and leaves the rest to the envelope', () => {
    expect(scoreErrorKey(refusal('EXAM_NOT_SCHEDULED'))).toBe('EXAM_NOT_SCHEDULED')
    expect(scoreErrorKey(refusal('EXAM_LOCKED'))).toBe('EXAM_LOCKED')
    expect(scoreErrorKey(new ComponentSumError(70, 72))).toBe('COMPONENT_SUM_MISMATCH')
    expect(scoreErrorKey(refusal('SOMETHING_ELSE'))).toBeNull()
    expect(scoreErrorKey(new Error('offline'))).toBeNull()
  })
})
