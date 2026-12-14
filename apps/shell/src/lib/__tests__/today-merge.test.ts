/**
 * Round 4 C-01: Today joins each job's content. Cards once each in job order,
 * Needs you once each and never a figure the strip already shows, settled only
 * when every job is, and attendance by grade in grade order.
 */
import { describe, expect, it } from 'vitest'
import { attendanceByGrade, mergeToday, type JobContent } from '../today-merge'

const ABILITIES = { setUpYear: false, setUpClasses: false }
const part = (o: Partial<JobContent>): JobContent => ({ cards: [], needs: [], needsComplete: true, abilities: ABILITIES, ...o })

describe('mergeToday', () => {
  it('joins the lead and teach jobs: each card once, in job order', () => {
    const merged = mergeToday([
      ['lead', part({ cards: [{ id: 'signIns', staff: 2 }, { id: 'exams', results: 1, exam: null }] })],
      ['teach', part({ cards: [{ id: 'yourStudents', count: 3 }, { id: 'exams', results: 1, exam: null }] })],
    ])
    expect(merged.cards.map((c) => c.id)).toEqual(['signIns', 'exams', 'yourStudents'])
  })

  it('keeps no Needs you row that repeats a tile, and keeps a teacher’s own classes', () => {
    const merged = mergeToday([
      [
        'lead',
        part({
          cards: [{ id: 'signIns', staff: 2 }, { id: 'exams', results: 1, exam: null }],
          needs: [
            { id: 'setup', done: 1, total: 4, href: '/x' },
            { id: 'classes', count: 5, mine: false },
            { id: 'signIns', count: 2 },
            { id: 'examResults', count: 1 },
          ],
        }),
      ],
      ['teach', part({ needs: [{ id: 'classAttendance', sectionId: 's1', name: '7 A' }, { id: 'classes', count: 4, mine: true }] })],
    ])
    expect(merged.needs?.map((n) => n.id)).toEqual(['setup', 'classes', 'classAttendance', 'classes'])
    // No attendance tile here, so the school's classes stay; with one they go.
    const withTile = mergeToday([['lead', part({ cards: [{ id: 'notMarked', classes: [] as never }], needs: [{ id: 'classes', count: 5, mine: false }] })]])
    expect(withTile.needs).toEqual([])
  })

  it('waits for every job, and says all clear only when every job is complete', () => {
    expect(mergeToday([['lead', part({})], ['teach', part({ needs: null })]]).needs).toBeNull()
    expect(mergeToday([['lead', part({})], ['money', part({ needsComplete: false })]]).needsComplete).toBe(false)
    // Every row is on a tile: nothing left to list, but the day is not clear.
    const onTile = mergeToday([['lead', part({ cards: [{ id: 'signIns' } as never], needs: [{ id: 'signIns', count: 3 } as never] })]])
    expect(onTile.needs).toEqual([])
    expect(onTile.needsComplete).toBe(false)
    // A phone's card row scrolls: it keeps the row.
    expect(mergeToday([['lead', part({ cards: [{ id: 'signIns' } as never], needs: [{ id: 'signIns', count: 3 } as never] })]], { tiles: 'keep' }).needs).toHaveLength(1)
    expect(mergeToday([['lead', part({ settled: false })]]).settled).toBe(false)
  })

  it('joins abilities', () => {
    expect(mergeToday([['lead', part({ abilities: { setUpYear: true, setUpClasses: false } })], ['teach', part({})]]).abilities).toEqual({ setUpYear: true, setUpClasses: false })
  })
})

describe('attendanceByGrade', () => {
  it('orders Nursery → Grade 10 and drops grades with no students', () => {
    const rows = attendanceByGrade({
      '10': { total: 40, present: 38, absent: 2, recordedCount: 40 },
      '2': { total: 30, present: 0, absent: 0, recordedCount: 0 },
      NUR: { total: 20, present: 18, absent: 1 },
      '3': { total: 0, present: 0, absent: 0 },
    })
    expect(rows.map((r) => r.grade)).toEqual(['NUR', '2', '10'])
    expect(rows[0].marked).toBeNull()
    expect(rows[2]).toEqual({ grade: '10', total: 40, present: 38, absent: 2, marked: 40 })
  })
})
