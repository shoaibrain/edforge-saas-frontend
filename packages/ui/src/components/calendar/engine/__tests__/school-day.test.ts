import { describe, expect, it } from 'vitest'
import { createKindRegistry, schoolDay, type BellPeriod, type CalendarItem, type LessonMark, type SchoolDayInput } from '..'

const bell: BellPeriod[] = [
  { id: 'p1', name: 'Period 1', start: 570, end: 615 },
  { id: 'p2', name: 'Period 2', start: 615, end: 660 },
  { id: 'lunch', name: 'Lunch', start: 660, end: 690, isBreak: true },
  { id: 'p3', name: 'Period 3', start: 690, end: 735 },
]
const kinds = createKindRegistry()
const date = '2027-02-10'
const marks: LessonMark[] = [
  { type: 'covered', className: 'Grade 11 B', period: 'p2', subject: 'Science', who: 'Walter Lawson' },
  { type: 'away', className: 'Grade 3 A', period: 'p3', place: 'in the library' },
  { type: 'away', className: 'Grade 3 B', period: 'p3', place: 'in the library' },
  { type: 'notMarked', className: 'Grade 7 A', period: 'p1' },
  { type: 'notMarked', className: 'Grade 9 B', period: 'p1' },
  { type: 'noTeacher', className: 'Grade 6 A', period: 'p2', subject: 'Art', who: 'Paige Lawson isn’t in yet' },
]
const item = (id: string, more: Partial<CalendarItem> = {}): CalendarItem => ({ id, kind: 'meeting', title: id, start: date, ...more })
const build = (more: Partial<SchoolDayInput> = {}) => schoolDay({ date, bell, classes: { p1: 26, p2: 26, p3: 26 }, marks, items: [], kinds, now: 648, ...more })

describe('schoolDay', () => {
  it('reads each period as one line, with the lessons that are not as planned', () => {
    expect(build().rows.map((row) => [row.name, row.state, row.lessons ?? row.quiet, row.marks.map((mark) => mark.words)])).toEqual([
      ['Period 1', 'past', '26 classes taught', ['2 not marked']],
      ['Period 2', 'now', '25 of 26 classes have their teacher', ['1 no teacher', '1 covered']],
      ['Lunch', 'next', '30 minutes', []],
      ['Period 3', 'next', '26 classes', ['2 in the library']],
    ])
  })

  it('has no period on when the day is over or still to come', () => {
    expect(new Set(build({ now: Infinity }).rows.map((row) => row.state))).toEqual(new Set(['past']))
    expect(new Set(build({ now: -Infinity }).rows.map((row) => row.state))).toEqual(new Set(['next']))
  })

  it('puts an event in the period it starts in, and shows before and after school only when something is on', () => {
    const { rows } = build({ items: [item('briefing', { startMinute: 540 }), item('edge', { startMinute: 615 }), item('lunch club', { startMinute: 670 }), item('soccer', { startMinute: 735 })] })
    expect(rows.map((row) => [row.id, row.items.map((each) => each.id)])).toEqual([
      ['before', ['briefing']],
      ['p1', []],
      ['p2', ['edge']],
      ['lunch', ['lunch club']],
      ['p3', []],
      ['after', ['soccer']],
    ])
    expect(rows.find((row) => row.id === 'lunch')!.quiet).toBeUndefined()
  })

  it('names what needs someone, a missing teacher first', () => {
    const chased = item('museum', { startMinute: 700, status: { word: '3 haven’t seen it', tone: 'warning', note: 'Parents were told at 8:10 AM.' } })
    const { needs, notes } = build({ items: [chased, item('plain', { startMinute: 700, status: { word: 'Covered' } })] })
    expect(needs.map((need) => [need.under, need.title, need.detail])).toEqual([
      ['Period 2', 'Grade 6 A has no teacher', 'Art · Paige Lawson isn’t in yet'],
      ['Period 1', 'Grades 7 A and 9 B not marked', 'Attendance wasn’t taken in 2 classes'],
      ['Period 3', 'museum', 'Parents were told at 8:10 AM. 3 haven’t seen it'],
    ])
    expect(notes.map((note) => note.words)).toEqual(['Grade 11 B Science is covered by Walter Lawson in Period 2', 'Grades 3 A and 3 B in the library, Period 3'])
  })

  it('counts the classes when there are too many to name', () => {
    const many = ['6 A', '8 C', '11 C', '12 B'].map((name): LessonMark => ({ type: 'noTeacher', className: `Grade ${name}`, period: 'p2', subject: 'Art' }))
    expect(build({ marks: many }).needs).toMatchObject([{ title: '4 classes have no teacher', classes: ['Grade 6 A', 'Grade 8 C', 'Grade 11 C', 'Grade 12 B'] }])
    expect(build({ marks: many }).needs[0]!.detail).toBeUndefined()
    const young: LessonMark[] = ['Kindergarten', 'Grade 1'].map((className) => ({ type: 'notMarked', className, period: 'p1' }))
    expect(build({ marks: young }).needs[0]!.title).toBe('Kindergarten and Grade 1 not marked')
  })

  it('keeps a class that is away in two places apart', () => {
    const { notes } = build({ marks: [{ type: 'away', className: 'Grade 3 A', period: 'p3', place: 'in the library' }, { type: 'away', className: 'Grade 4 A', period: 'p3', place: 'at the museum' }] })
    expect(notes.map((note) => note.words)).toEqual(['Grade 3 A in the library, Period 3', 'Grade 4 A at the museum, Period 3'])
  })

  it('lists what is on all day, then who is away, the longest first', () => {
    const { allDay } = build({ items: [item('Allison', { kind: 'leave' }), item('Ryan', { kind: 'leave', end: '2027-02-12' }), item('Tuition', { kind: 'fees' })] })
    expect(allDay.map((each) => each.id)).toEqual(['Tuition', 'Ryan', 'Allison'])
  })
})
