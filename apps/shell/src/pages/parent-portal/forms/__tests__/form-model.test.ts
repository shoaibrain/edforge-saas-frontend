import { describe, expect, it } from 'vitest'
import { buildAnswerBody, changedCount, missingRequired, notReady } from '../form-model'
import type { GuardianForm } from '@edforge/api-client/school-life'

const form = {
  status: 'published',
  requiresSignature: true,
  questions: [
    { id: 'q1', type: 'yes_no', label: 'May your child join?', required: true },
    { id: 'q2', type: 'choice', label: 'Lunch', options: ['Packed', 'School'], required: true },
    { id: 'q3', type: 'text', label: 'Anything else', required: false },
  ],
} as unknown as GuardianForm

describe('guardian form answers', () => {
  it('counts a no as an answer and a blank text as none', () => {
    expect(missingRequired(form, { q1: false })).toEqual(['q2'])
    expect(missingRequired(form, { q1: false, q2: 'Packed', q3: '  ' })).toEqual([])
  })

  it('needs the answers first, then the typed name', () => {
    expect(notReady(form, { answers: { q1: true }, signatureName: '' })).toBe('answers')
    expect(notReady(form, { answers: { q1: true, q2: 'Packed' }, signatureName: 'S' })).toBe('signature')
    expect(notReady(form, { answers: { q1: true, q2: 'Packed' }, signatureName: 'Sarita Sharma' })).toBeNull()
  })

  it('sends only answered questions, the name, and the version when changing', () => {
    const draft = { answers: { q1: true, q2: 'School', q3: ' ' }, signatureName: ' Sarita Sharma ' }
    expect(buildAnswerBody(form, draft)).toEqual({ answers: { q1: true, q2: 'School' }, signatureName: 'Sarita Sharma' })
    expect(buildAnswerBody(form, draft, { version: 3 })).toMatchObject({ version: 3 })
  })

  it('counts changed answers', () => {
    expect(changedCount(form, { q1: true, q2: 'School' }, { q1: true, q2: 'Packed' })).toBe(1)
  })
})
