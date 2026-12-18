import { describe, expect, it } from 'vitest'
import { EMPTY_DRAFT, canAddQuestion, draftProblems, moveQuestion, newQuestion, toCreateBody, toUpdateBody, type FormDraft } from '../compose-model'

const ok: FormDraft = {
  title: ' Trip ',
  body: '',
  dueDate: '2026-12-27',
  requiresSignature: true,
  gradeLevels: ['7'],
  questions: [
    { id: 'q1', type: 'yes_no', label: 'May your child join?', options: [], required: true },
    { id: 'q2', type: 'choice', label: 'Lunch', options: ['Packed', ' School ', ''], required: false },
  ],
}

describe('compose a guardian form', () => {
  it('names what stops a publish', () => {
    expect(draftProblems(ok, '2026-12-16').count).toBe(0)
    const bad = draftProblems({ ...EMPTY_DRAFT, dueDate: '2026-12-01' }, '2026-12-16')
    expect(bad).toMatchObject({ title: true, due: 'past', empty: true })
    const q = draftProblems({ ...ok, questions: [{ ...ok.questions[1], options: ['A', 'a ', 'A'] }, { ...ok.questions[0], label: ' ' }] }, '2026-12-16')
    expect(q.questions).toEqual({ q2: 'optionsDiffer', q1: 'label' })
  })

  it('a signature alone is a form', () => {
    expect(draftProblems({ ...ok, questions: [] }, '2026-12-16').empty).toBe(false)
  })

  it('sends the contract body, trimmed, with options cleaned and no empty audience', () => {
    expect(toCreateBody({ ...ok, gradeLevels: [] }, true)).toEqual({
      title: 'Trip',
      dueDate: '2026-12-27',
      questions: [
        { id: 'q1', type: 'yes_no', label: 'May your child join?', required: true },
        { id: 'q2', type: 'choice', label: 'Lunch', options: ['Packed', 'School'], required: false },
      ],
      requiresSignature: true,
      publish: true,
    })
  })

  it('leaves questions out of an edit once published', () => {
    expect(toUpdateBody(ok, 3, { locked: true })).toEqual({ title: 'Trip', body: null, dueDate: '2026-12-27', gradeLevels: ['7'], version: 3 })
    expect(toUpdateBody(ok, 3, { locked: false, action: 'publish' })).toMatchObject({ action: 'publish', version: 3, requiresSignature: true })
  })

  it('stops at 20 questions and mints unique ids', () => {
    const twenty = { questions: Array.from({ length: 20 }, (_, i) => ({ id: `q${i + 1}`, type: 'text' as const, label: 'x', options: [], required: false })) }
    expect(canAddQuestion(twenty)).toBe(false)
    expect(newQuestion({ questions: [{ ...twenty.questions[0], id: 'q2' }] }, 'choice')).toMatchObject({ id: 'q3', options: ['', ''] })
  })

  it('moves a question and stops at the ends', () => {
    expect(moveQuestion(ok.questions, 0, 1).map((q) => q.id)).toEqual(['q2', 'q1'])
    expect(moveQuestion(ok.questions, 0, -1).map((q) => q.id)).toEqual(['q1', 'q2'])
  })
})
