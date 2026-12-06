import { describe, expect, it } from 'vitest'
import { examBuckets, readyToPublish, resultsBuilt } from './buckets'

const ex = (examId: string, status: string, resultGenerationStatus?: string) => ({ examId, status, resultGenerationStatus }) as never

describe('examBuckets (W2-C2, L-23)', () => {
  const exams = [
    ex('d1', 'draft'),
    ex('s1', 'scheduled'),
    ex('c1', 'closed', 'generated'),
    ex('c2', 'closed', 'generated'),
    ex('c3', 'closed', 'pending'),
    ex('c4', 'closed', 'generated'),
    ex('p1', 'published', 'generated'),
  ]

  it('counts exams ready to publish: built, with draft cards left or not yet counted', () => {
    const b = examBuckets(exams)
    expect(b.draftIds).toEqual(['d1'])
    expect(b.builtIds).toEqual(['c1', 'c2', 'c4'])
    expect(b.readyIds).toEqual(['c1', 'c2', 'c4'])
    // An uncounted exam leaves the cards unnamed, never 0.
    expect(b.cards).toBeNull()
  })

  it('drops an exam whose cards are all published, and names the cards apart once all are counted', () => {
    const cards = new Map([
      ['c1', { drafts: 31, capped: false }],
      ['c2', { drafts: 20, capped: false }],
      ['c4', { drafts: 0, capped: false }],
    ])
    const b = examBuckets(exams, cards)
    expect(b.readyIds).toEqual(['c1', 'c2'])
    expect(b.cards).toEqual({ count: 51, capped: false })
  })

  it('carries a capped count, and names no cards when nothing is ready', () => {
    expect(examBuckets(exams, new Map([['c1', { drafts: 500, capped: true }], ['c2', { drafts: 1, capped: false }], ['c4', { drafts: 0, capped: false }]])).cards).toEqual({ count: 501, capped: true })
    expect(examBuckets([ex('d1', 'draft')]).cards).toBeNull()
  })

  it('readyToPublish and resultsBuilt agree with the buckets', () => {
    expect(resultsBuilt(ex('x', 'published', 'generated'))).toBe(false)
    expect(readyToPublish(ex('x', 'closed', 'generated'), new Map())).toBe(true)
    expect(readyToPublish(ex('x', 'closed', 'generated'), new Map([['x', { drafts: 0, capped: false }]]))).toBe(false)
  })
})
