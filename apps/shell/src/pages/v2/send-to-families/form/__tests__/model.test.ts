import { describe, expect, it } from 'vitest'
import { blockedBy, createBody, emptyDraft, newQuestion, updateBody } from '../model'

const draft = { ...emptyDraft(), title: ' Museum trip ', dueDate: '2027-03-01', audience: 'grades' as const, gradeLevels: ['8'] }

describe('a family form', () => {
  it('says what stops it', () => {
    expect(blockedBy(emptyDraft(), '2027-02-10', true)).toBe('Give the form a title.')
    expect(blockedBy({ ...draft, dueDate: '2027-02-01' }, '2027-02-10', true)).toMatch(/passed/)
    expect(blockedBy({ ...draft, signature: false }, '2027-02-10', true)).toMatch(/question or ask/)
    expect(blockedBy({ ...draft, questions: [{ ...newQuestion('choice', []), label: 'Lunch', options: ['A', 'A'] }] }, '2027-02-10', true)).toMatch(/different/)
    expect(blockedBy(draft, '2027-02-10', true)).toBeNull()
  })

  it('sends only who the form is for', () => {
    expect(createBody(draft, true)).toEqual({ title: 'Museum trip', dueDate: '2027-03-01', questions: [], requiresSignature: true, gradeLevels: ['8'], publish: true })
  })

  it('changes only words and the day once published', () => {
    expect(updateBody(draft, 3, true, false)).toEqual({ title: 'Museum trip', body: null, dueDate: '2027-03-01', version: 3 })
  })
})
