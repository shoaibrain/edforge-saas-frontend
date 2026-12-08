/**
 * Round 4, Anchor 2: the Academics overview's rollups. Grades in the school's
 * grade order, figures left out (null) rather than drawn as 0, the term today
 * falls in, and the exams by stage.
 */
import { describe, expect, it } from 'vitest'
import { examPipeline, gradeRollup, termProgress } from '../academics-rollup'

describe('gradeRollup', () => {
  it('orders grades Nursery → Grade 10 and joins enrolment with today', () => {
    const rows = gradeRollup(
      { '10': 40, '2': 50, NUR: 20, LKG: 22 },
      { '2': { total: 50, present: 45, absent: 3, recordedCount: 48 }, NUR: { total: 20, present: 18, absent: 2 } },
    )
    expect(rows.map((r) => r.grade)).toEqual(['NUR', 'LKG', '2', '10'])
    expect(rows[0]).toEqual({ grade: 'NUR', enrolled: 20, today: { marked: null, present: 18, absent: 2 } })
    expect(rows[2].today).toEqual({ marked: 48, present: 45, absent: 3 })
    expect(rows[1].today).toBeNull()
  })

  it('keeps a grade the day counts when enrolment is not the reader’s, and drops empty grades', () => {
    const rows = gradeRollup(null, { '5': { total: 30, present: 28, absent: 2 }, '6': { total: 0, present: 0, absent: 0 } })
    expect(rows).toEqual([{ grade: '5', enrolled: null, today: { marked: null, present: 28, absent: 2 } }])
  })

  it('is empty when nothing is known', () => {
    expect(gradeRollup(null, undefined)).toEqual([])
  })
})

describe('termProgress', () => {
  const terms = [
    { name: 'First term', startDate: '2026-04-14', endDate: '2026-08-15' },
    { name: 'Second term', startDate: '2026-08-16', endDate: '2026-12-15' },
  ]
  it('finds the term today falls in, counting today', () => {
    expect(termProgress(terms, '2026-08-16')).toEqual({ name: 'Second term', start: '2026-08-16', end: '2026-12-15', day: 1, days: 122 })
    expect(termProgress(terms, '2026-12-15')?.day).toBe(122)
  })
  it('is null between and outside terms', () => {
    expect(termProgress(terms, '2027-01-01')).toBeNull()
    expect(termProgress(undefined, '2026-08-20')).toBeNull()
  })
})

describe('examPipeline', () => {
  it('counts exams by stage', () => {
    const p = examPipeline(
      [
        { status: 'draft' },
        { status: 'scheduled' },
        { status: 'in_progress' },
        { status: 'closed', resultGenerationStatus: 'generated' },
        { status: 'closed', resultGenerationStatus: 'pending' },
        { status: 'published' },
      ],
      1,
    )
    expect(p).toEqual({ stages: { draft: 1, underWay: 3, built: 1, published: 1 }, ready: 1, total: 6 })
  })
})
