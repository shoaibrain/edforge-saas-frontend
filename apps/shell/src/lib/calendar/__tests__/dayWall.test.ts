import { describe, expect, it } from 'vitest'
import type { TimetablePeriodDto } from '@aibrains/shared-types'
import { columnsOf, markOf, phaseOf, rowsOf, tallyOf } from '../dayWall'
import type { BellPeriod } from '../weekLayout'

const bell = (id: string, start: string, end: string, periodType = 'instructional'): BellPeriod => ({ periodId: id, classPeriodName: id, startTime: start, endTime: end, periodType })
const BELL = [bell('p1', '09:30', '10:15'), bell('p2', '10:15', '11:00'), bell('br', '11:00', '11:30', 'lunch')]

const lesson = (sectionName: string, classPeriodId: string, over: Partial<TimetablePeriodDto> = {}): TimetablePeriodDto => ({
  order: 1,
  classPeriodId,
  periodName: null,
  startTime: '09:30',
  endTime: '10:15',
  sectionId: `s-${sectionName}`,
  sectionName,
  courseName: 'Maths',
  room: '4',
  staff: [{ staffId: 't1', name: 'Mina Rai', role: 'primary' }],
  cover: null,
  attendanceTaken: true,
  ...over,
})

describe('the Day wall model', () => {
  it('places a period before, at and after the clock, and by day', () => {
    expect(phaseOf('2026-12-16', '2026-12-16', 10 * 60 + 48, '10:15', '11:00')).toBe('now')
    expect(phaseOf('2026-12-16', '2026-12-16', 10 * 60 + 48, '09:30', '10:15')).toBe('past')
    expect(phaseOf('2026-12-16', '2026-12-16', 10 * 60 + 48, '11:00', '11:45')).toBe('next')
    expect(phaseOf('2026-12-15', '2026-12-16', null, '11:00', '11:45')).toBe('past')
    expect(phaseOf('2026-12-17', '2026-12-16', null, '09:30', '10:15')).toBe('next')
  })

  it('numbers the periods, leaves the break unnumbered, and adds a period the bell lacks', () => {
    const cols = columnsOf(BELL, [lesson('1 A', 'extra', { startTime: '12:00', endTime: '12:45' })], '2026-12-16', '2026-12-16', 10 * 60 + 48)
    expect(cols.map((c) => [c.id, c.number, c.isBreak, c.phase])).toEqual([
      ['p1', 1, false, 'past'],
      ['p2', 2, false, 'now'],
      ['br', 0, true, 'next'],
      ['extra', 3, false, 'next'],
    ])
  })

  it('marks no teacher, cover, and not marked only once the period has begun', () => {
    expect(markOf(lesson('4 A', 'p2', { staff: [], coverNeeded: { absentStaffId: 'x', absentName: 'Pooja Lama' } }), 'now')).toBe('noTeacher')
    expect(markOf(lesson('4 A', 'p2', { staff: [] }), 'next')).toBe('noTeacher')
    expect(markOf(lesson('6 A', 'p1', { cover: { substituteStaffId: 's', substituteName: 'Bikash Lama' } }), 'past')).toBe('cover')
    expect(markOf(lesson('5 A', 'p1', { attendanceTaken: false }), 'past')).toBe('notMarked')
    expect(markOf(lesson('5 A', 'p2', { attendanceTaken: false }), 'now')).toBeNull()
    expect(markOf(lesson('5 A', 'p1', { attendanceTaken: null }), 'past')).toBeNull()
  })

  it('groups classes by grade in the order read, tallies exceptions and counts find hits', () => {
    const cols = columnsOf(BELL, [], '2026-12-16', '2026-12-16', 10 * 60 + 48)
    const periods = [
      lesson('Nursery', 'p1'),
      lesson('LKG', 'p1'),
      lesson('2 A', 'p1', { attendanceTaken: false }),
      lesson('1 A', 'p1', { courseName: 'Science' }),
      lesson('1 A', 'p2', { courseName: 'Science', staff: [] }),
    ]
    const rows = rowsOf(periods, cols, 'science')
    expect(rows.map((r) => [r.name, r.first])).toEqual([['Nursery', false], ['LKG', false], ['1 A', true], ['2 A', true]])
    const tally = tallyOf(rows, cols)
    expect(tally.total).toEqual({ noTeacher: 1, notMarked: 1, cover: 0 })
    expect([tally.hits, tally.hitsNow]).toEqual([2, 1])
  })
})
