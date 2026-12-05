/** EXM-3: the PATCH body for a changed mark matches updateExamScoreSchema (Not taking carries no marks). */
import { describe, expect, it } from 'vitest'
import { updateExamScoreSchema } from '@aibrains/shared-types'
import { markPatchBody } from '../useExamScores'

describe('markPatchBody', () => {
  it('sends Not taking alone, marks alone, and clears the flag only with marks', () => {
    const cases = [
      [{ scoreId: 's', enrollmentId: 'e', notTaking: true }, { notTaking: true }],
      [{ scoreId: 's', enrollmentId: 'e', rawScore: 40 }, { rawScore: 40 }],
      [{ scoreId: 's', enrollmentId: 'e', rawScore: 70, componentScores: { TH: 50, PR: 20 }, notTaking: false }, { rawScore: 70, componentScores: { TH: 50, PR: 20 }, notTaking: false }],
    ] as const
    for (const [patch, body] of cases) {
      expect(markPatchBody(patch)).toEqual(body)
      expect(updateExamScoreSchema.safeParse(markPatchBody(patch)).success).toBe(true)
    }
  })
})
