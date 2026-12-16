import { describe, expect, it } from 'vitest'
import { classroomsExpectedToday, examReadyToPublish, examResultsBuilt, paymentsReceivedCount } from './figures'

describe('paymentsReceivedCount', () => {
  it('counts completed, partly refunded and refunded payments, not voided, pending or failed', () => {
    const s = { completed: { count: 4 }, partiallyRefunded: { count: 1 }, refunded: { count: 2 } }
    expect(paymentsReceivedCount(s as never)).toBe(7)
  })
})

describe('examReadyToPublish', () => {
  const built = { status: 'closed', resultGenerationStatus: 'generated' }
  it('needs a closed exam with generated results', () => {
    expect(examResultsBuilt(built)).toBe(true)
    expect(examReadyToPublish({ status: 'closed', resultGenerationStatus: 'pending' }, 3)).toBe(false)
    expect(examReadyToPublish({ status: 'scheduled', resultGenerationStatus: 'generated' }, 3)).toBe(false)
  })
  it('is no longer ready once every draft card is published', () => {
    expect(examReadyToPublish(built, 0)).toBe(false)
    expect(examReadyToPublish(built, 3)).toBe(true)
  })
  it('counts an exam whose draft cards are not counted, never as 0', () => {
    expect(examReadyToPublish(built, undefined)).toBe(true)
  })
})

describe('classroomsExpectedToday', () => {
  const sections = [{ sectionId: 'a' }, { sectionId: 'b', expected: false }, { sectionId: 'c', expected: true }, { sectionId: 'old' }]
  it('keeps the classrooms expected today that are open this year', () => {
    expect(classroomsExpectedToday(sections, new Set(['a', 'b', 'c'])).map((s) => s.sectionId)).toEqual(['a', 'c'])
  })
  it('leaves the overview list standing when the open classrooms are unknown', () => {
    expect(classroomsExpectedToday(sections, null).map((s) => s.sectionId)).toEqual(['a', 'c', 'old'])
  })
})
