import { describe, expect, it } from 'vitest'
import { resultCardResponseSchema } from '@aibrains/shared-types'
import { FALL_CARDS } from '../fixtures/sample-school/result-cards'

describe("the fall term's report cards", () => {
  it('are one per student of Grades 6 to 12, in the shape the server answers with', () => {
    expect(new Set(FALL_CARDS.map((c) => c.studentId)).size).toBe(FALL_CARDS.length)
    expect(FALL_CARDS.length).toBeGreaterThan(280)
    for (const card of FALL_CARDS) expect(resultCardResponseSchema.safeParse(card).error).toBeUndefined()
  })
})
