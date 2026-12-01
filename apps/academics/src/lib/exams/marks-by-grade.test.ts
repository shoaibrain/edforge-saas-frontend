import { describe, expect, it } from 'vitest'
import { furthestBehind, marksByGrade, paperDone } from './marks-by-grade'

const grades: Record<string, string[]> = { math: ['9', '10'], opt: ['10'], art: [] }
const of = (id: string) => grades[id]

describe('marks by grade', () => {
  it('counts each paper under the exam grades it sits, in school order', () => {
    const papers = [
      { courseId: 'math', marked: 3, expected: 3 },
      { courseId: 'opt', marked: 1, expected: 2 },
      { courseId: 'art', marked: 0, expected: 5 },
    ]
    const out = marksByGrade(papers, of, ['10', '9'], ['9', '10'])
    expect(out.grades).toEqual([
      { grade: '9', done: 1, total: 1 },
      { grade: '10', done: 1, total: 2 },
    ])
    expect(out.ungraded.map((p) => p.courseId)).toEqual(['art'])
  })

  it('names the grade with the smallest share in, and none when all are in', () => {
    expect(furthestBehind([{ grade: '9', done: 1, total: 2 }, { grade: '10', done: 0, total: 3 }, { grade: '8', done: 2, total: 2 }])?.grade).toBe('10')
    expect(furthestBehind([{ grade: '9', done: 2, total: 2 }])).toBeNull()
  })

  it('never calls a paper in without a count of who sits it', () => {
    expect(paperDone({ marked: 4, expected: null })).toBe(false)
    expect(paperDone({ marked: 0, expected: 0 })).toBe(false)
  })
})
