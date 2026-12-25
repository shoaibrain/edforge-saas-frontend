import { describe, expect, it } from 'vitest'
import { leadLine, placeChildren, tally, word, type Answer, type Question } from '../model'

const trip: Question = { id: 'go', type: 'yes_no', label: 'May your child go?', required: true }
const lunch: Question = { id: 'lunch', type: 'choice', label: 'Lunch', options: ['Packed', 'School'], required: false }
const answer = (studentId: string, answers: Answer['answers']): Answer => ({ formId: 'f', studentId, answers, submittedBy: 'p', submittedAt: '2027-02-09T00:00:00Z', version: 1 })
const answers = [answer('a', { go: true, lunch: 'Packed' }), answer('b', { go: false })]

describe('who answered', () => {
  it('counts yes, no and not yet over everyone asked', () => {
    expect(leadLine([trip], answers, 1, false)).toBe('1 of 3 families said yes · 1 said no · 1 hasn’t answered')
  })

  it('places each asked child once and counts the ones with no classroom', () => {
    const rooms = [
      { sectionId: '1', name: '8 B', students: [{ studentId: 'a', name: 'A' }, { studentId: 'x', name: 'Not asked' }] },
      { sectionId: '2', name: '8 C', students: [{ studentId: 'a', name: 'A' }, { studentId: 'b', name: 'B' }] },
    ]
    const placed = placeChildren(rooms, answers, ['c'])
    expect(placed.groups.map((g) => g.children.map((c) => c.studentId))).toEqual([['a'], ['b']])
    expect(placed.unplaced).toBe(1)
  })

  it('sums a choice and says who left it blank', () => {
    expect(tally(lunch, answers)).toEqual({ kind: 'parts', parts: [{ label: 'Packed', count: 1 }, { label: 'School', count: 0 }], blank: 1 })
  })

  it('never reads silence as an answer', () => {
    expect(word({ studentId: 'c', name: 'C' }, trip, false)).toEqual({ text: 'Not yet', tone: 'missing' })
    expect(word({ studentId: 'c', name: 'C' }, trip, true).text).toBe('Didn’t answer')
  })
})
