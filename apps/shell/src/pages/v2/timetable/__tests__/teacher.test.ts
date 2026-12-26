import { describe, expect, it } from 'vitest'
import { bellShape, examSentence } from '../school/model'

const bell = (periodId: string, startTime: string, endTime: string, periodType = 'instructional', periodSet?: string) => ({ periodId, startTime, endTime, periodType, periodSet })

describe("a teacher's periods", () => {
  const bells = [bell('p2', '10:15', '10:55'), bell('p1', '09:30', '10:10'), bell('lunch', '11:00', '11:30', 'lunch'), bell('p3', '11:30', '12:10')]

  it('draws every period of the school day, free ones too, with lunch where it falls', () => {
    const shape = bellShape(bells, [{ classPeriodId: 'p1' }])
    expect(shape.periods.map((p) => [p.id, p.number])).toEqual([['p1', 1], ['p2', 2], ['p3', 3]])
    expect(shape.lunch).toEqual({ after: 1, start: '11:00', end: '11:30' })
  })

  it('keeps to the set of bells the teacher is in', () => {
    const two = [bell('a', '09:00', '09:40', 'instructional', 'Lower'), bell('b', '09:15', '09:55', 'instructional', 'Upper')]
    expect(bellShape(two, [{ classPeriodId: 'b' }]).periods.map((p) => p.id)).toEqual(['b'])
  })
})

describe('the exam sentence', () => {
  it('agrees with the name the school gave the exam', () => {
    const plan = { periods: [], lunch: null, classes: [] }
    const said = (name: string) => examSentence([{ date: '2026-12-27', grades: ['8'], start: '09:00', end: null, subject: 'Math' }], plan, 'Sunday', { name, first: false })
    expect(said('Grade 8 weekend test')).toContain('Grade 8 weekend test continues.')
    expect(said('Winter term exams')).toContain('Winter term exams continue.')
  })
})
