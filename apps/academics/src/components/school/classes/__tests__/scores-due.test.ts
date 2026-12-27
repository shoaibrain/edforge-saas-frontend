import { describe, expect, it } from 'vitest'
import { scoresDue } from '../useScoresDue'

const sheet = (o: object = {}) => ({ examCourseId: 'p1', sectionId: 's1', part: 'whole', state: 'entering' as const, allowed: ['edit'], progress: { students: 20, entered: 12, notTaking: 2, missing: 6 }, ...o })
const exam = (...items: ReturnType<typeof sheet>[]) => [{ examId: 'e1', examName: 'Unit test 2', items }]

describe('scoresDue', () => {
  it('counts the students who sit the paper', () => {
    expect(scoresDue(exam(sheet()), ['s1'])).toEqual({ exam: 'Unit test 2', examId: 'e1', paper: 'p1', sectionId: 's1', entered: 12, total: 18 })
  })

  it.each([
    ['is another classroom', sheet({ sectionId: 's2' })],
    ['was sent for checking', sheet({ state: 'submitted' })],
    ['may not be written by the caller', sheet({ allowed: [] })],
    ['has every mark', sheet({ progress: { students: 20, entered: 18, notTaking: 2, missing: 0 } })],
  ])('says nothing when the sheet %s', (_, s) => {
    expect(scoresDue(exam(s), ['s1'])).toBeNull()
  })
})
