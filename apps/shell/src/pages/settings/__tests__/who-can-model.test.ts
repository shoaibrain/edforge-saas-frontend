import { describe, expect, it } from 'vitest'
import type { AccessChoices } from '@/services/access-choices.service'
import { changedAnswers, firstLoss } from '../who-can-model'

const data: AccessChoices = {
  schoolId: 's',
  version: 2,
  questions: [
    { question: 'staffSignIns', choices: ['adminsOnly', 'principal'], default: 'adminsOnly', answer: null },
    { question: 'results', choices: ['adminsOnly', 'principal', 'vicePrincipal'], default: 'vicePrincipal', answer: 'principal' },
  ],
}

describe('who can do what', () => {
  it('sends only what differs, and the default as no answer', () => {
    expect(changedAnswers(data, {})).toEqual({})
    expect(changedAnswers(data, { staffSignIns: 'adminsOnly', results: 'principal' })).toEqual({})
    expect(changedAnswers(data, { staffSignIns: 'principal', results: 'vicePrincipal' })).toEqual({ staffSignIns: 'principal', results: null })
  })

  it('names who loses a job, and nobody when a choice only widens', () => {
    expect(firstLoss(data, { results: 'adminsOnly' })).toEqual({ question: 'results', roles: ['Principal'] })
    expect(firstLoss(data, { results: 'vicePrincipal' })).toBeNull()
  })
})
