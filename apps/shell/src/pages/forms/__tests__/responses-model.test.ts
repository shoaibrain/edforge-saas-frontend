import { describe, expect, it } from 'vitest'
import { leadCounts, summarize } from '../responses-model'
import type { GuardianForm, GuardianFormAnswers } from '@edforge/api-client/school-life'

const form = {
  questions: [
    { id: 'q1', type: 'yes_no', label: 'Join?', required: true },
    { id: 'q2', type: 'choice', label: 'Lunch', options: ['Packed', 'School'], required: true },
    { id: 'q3', type: 'text', label: 'Allergies', required: false },
  ],
} as unknown as GuardianForm
const r = (studentId: string, answers: Record<string, boolean | string>, name?: string) =>
  ({ studentId, answers, signature: name ? { name, signedAt: '', signedBy: '' } : undefined }) as unknown as GuardianFormAnswers

describe('form responses', () => {
  const rs = [r('a', { q1: true, q2: 'Packed', q3: 'Peanuts' }, 'Sarita Sharma'), r('b', { q1: false, q2: 'School', q3: '' }), r('c', { q1: true, q2: 'Packed' })]
  const sums = summarize(form, rs, { yes: 'Yes', no: 'No' })

  it('counts yes and no, choices in option order, and written answers with who signed', () => {
    expect(sums[0].counts).toEqual([{ label: 'Yes', n: 2 }, { label: 'No', n: 1 }])
    expect(sums[1].counts).toEqual([{ label: 'Packed', n: 2 }, { label: 'School', n: 1 }])
    expect(sums[2].written).toEqual([{ studentId: 'a', text: 'Peanuts', signedBy: 'Sarita Sharma' }])
    expect(sums[2].answered).toBe(1)
  })

  it('reads the lead from the first yes or no question', () => {
    expect(leadCounts(sums, 3, 7)).toMatchObject({ total: 10, answered: 3, missing: 7, yes: 2, no: 1 })
  })
})
