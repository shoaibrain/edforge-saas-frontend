import { describe, expect, it } from 'vitest'
import { timetableRows, type BellPeriod, type Lesson } from '..'

const bell: BellPeriod[] = [
  { id: 'p1', name: 'Period 1', start: 570, end: 615 },
  { id: 'p2', name: 'Period 2', start: 615, end: 660 },
  { id: 'p3', name: 'Period 3', start: 660, end: 705 },
  { id: 'lunch', name: 'Lunch', start: 705, end: 735, isBreak: true },
  { id: 'p4', name: 'Period 4', start: 735, end: 780 },
]
const lessons: Lesson[] = [
  { id: 'a', period: 'p1', title: 'Math, Grade 8 B', detail: 'Room 203', note: 'Marked at 9:41 AM' },
  { id: 'b', period: 'p2', title: 'Math, Grade 10 A', detail: 'Room 208' },
  { id: 'c', period: 'p4', title: 'Math, Grade 9 B' },
]

describe('timetableRows', () => {
  it('fills the free periods and the break in from the bell', () => {
    const rows = timetableRows(bell, lessons)
    expect(rows.map((row) => [row.under, row.title, row.detail, row.type])).toEqual([
      ['Period 1', 'Math, Grade 8 B', 'Room 203', undefined],
      ['Period 2', 'Math, Grade 10 A', 'Room 208', undefined],
      ['Period 3', 'Free', 'No class', 'free'],
      ['Lunch', 'Lunch', '30 minutes', 'break'],
      ['Period 4', 'Math, Grade 9 B', undefined, undefined],
    ])
    expect(rows.some((row) => row.now)).toBe(false)
    expect(rows.filter((row) => row.leads).map((row) => row.id)).toEqual(['a', 'b', 'c'])
  })

  it('names what a free period is used for, with nothing to open', () => {
    const row = timetableRows(bell, [{ id: 'd', period: 'p3', title: 'Free', detail: 'Scoring, Grade 11 tests', free: true }])[2]
    expect(row).toEqual({ id: 'd', start: 660, under: 'Period 3', title: 'Free', detail: 'Scoring, Grade 11 tests', type: 'free' })
  })

  it('says where the day has got to, and lets a lesson’s own note win', () => {
    const notes = (now: number) => timetableRows(bell, lessons, { now, progress: true }).map((row) => row.note)
    expect(notes(648)).toEqual(['Marked at 9:41 AM', 'Now', undefined, undefined, 'Next, in 87 minutes'])
    expect(notes(734)).toEqual(['Marked at 9:41 AM', 'Done', undefined, undefined, 'Next, in 1 minute'])
    expect(timetableRows(bell, lessons, { now: 648 }).map((row) => [row.now, row.note])[1]).toEqual([true, undefined])
  })

  it('hands over at the bell', () => {
    expect(timetableRows(bell, lessons, { now: 614 }).find((row) => row.now)?.id).toBe('a')
    expect(timetableRows(bell, lessons, { now: 615 }).find((row) => row.now)?.id).toBe('b')
  })

  it('can start from now', () => {
    expect(timetableRows(bell, lessons, { now: 648, fromNow: true })[0]!.id).toBe('b')
    expect(timetableRows(bell, lessons, { fromNow: true })).toHaveLength(5)
  })
})
