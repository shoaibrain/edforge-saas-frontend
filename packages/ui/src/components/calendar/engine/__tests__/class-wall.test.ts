import { describe, expect, it } from 'vitest'
import { classWall, openPeriod, type ClassLesson, type ClassWallInput } from '..'

const bell = [
  { id: 'p1', name: 'Period 1', start: 570, end: 615 },
  { id: 'p2', name: 'Period 2', start: 615, end: 660 },
  { id: 'lunch', name: 'Lunch', start: 660, end: 690, isBreak: true },
  { id: 'p3', name: 'Period 3', start: 690, end: 735 },
]
const classes = [
  { id: '6a', name: 'Grade 6 A', label: '6 A', group: '6' },
  { id: '6b', name: 'Grade 6 B', label: '6 B', group: '6' },
  { id: '10b', name: 'Grade 10 B', label: '10 B', group: '10' },
]
const lesson = (of: string, period: string, subject: string, teacher: string, more: Partial<ClassLesson> = {}): ClassLesson => ({ class: of, period, subject, teacher, teacherShort: teacher.split(' ')[0], ...more })
const lessons: ClassLesson[] = [
  lesson('10b', 'p2', 'Science', 'Walter Lawson', { mark: 'covered', coveringFor: 'Ryan Doyle' }),
  lesson('6a', 'p2', 'Art', 'Paige Lawson', { mark: 'noTeacher', note: 'Paige Lawson isn’t in yet' }),
  lesson('6b', 'p2', 'Math', 'Dale Orr'),
  lesson('6a', 'p1', 'Science', 'Elena Ruiz', { mark: 'notMarked' }),
  lesson('6b', 'p1', 'Art', 'Paige Lawson'),
  lesson('10b', 'p1', 'Math', 'Claire Young'),
  lesson('6b', 'p3', 'English', 'Bella Moss', { mark: 'away', place: 'in the library', placeShort: 'Library' }),
  lesson('6a', 'p3', 'Math', 'Dale Orr'),
  lesson('10b', 'p3', 'Music', 'Kyle Reed'),
]
const input = (more: Partial<ClassWallInput> = {}): ClassWallInput => ({ bell, classes, lessons, now: 648, ...more })

describe('classWall', () => {
  it('gives ink only to what isn’t as planned', () => {
    const { rows } = classWall(input())
    expect(rows.map((row) => row.cells.map((cell) => [cell.column, cell.text]))).toEqual([
      [[0, 'Not marked'], [1, 'No teacher']],
      [[3, 'Library']],
      [[1, 'Cover · Walter']],
    ])
    expect(rows.map((row) => row.first)).toEqual([false, false, true])
    expect(rows[0]!.said).toBe('Grade 6 A: Period 1 attendance not marked, Period 2 no teacher yet')
  })

  it('says it in one line, the most pressing first', () => {
    expect(classWall(input()).tally.map((each) => each.words)).toEqual(['1 class has no teacher', '1 not marked', '1 covered', '1 in the library', 'Every other lesson is as planned.'])
    expect(classWall(input({ lessons: lessons.filter((each) => !each.mark) })).tally).toEqual([{ words: 'Every lesson is as planned.' }])
  })

  it('knows what is over, on and to come', () => {
    const { periods } = classWall(input())
    expect(periods.map((period) => period.state)).toEqual(['past', 'now', 'next', 'next'])
    expect(periods[1]!.through).toBeCloseTo(33 / 45)
    expect(periods.map((period) => period.quiet)).toEqual(['All 3 taught and marked', 'All 3 have their teacher', '30 minutes', 'All 3 have their teacher'])
    expect(periods[1]!.counts.map((each) => each.words)).toEqual(['1 no teacher', '1 covered'])
  })

  it('finds by subject, teacher or class, and shows who takes what it found', () => {
    const wall = classWall(input({ find: ' science ' }))
    expect(wall.found).toEqual({ words: 'Science: 2 lessons today', now: '1 now, in Period 2' })
    expect(wall.rows[0]!.cells.map((cell) => [cell.text, cell.found, cell.label])).toEqual([
      ['Elena', true, 'Period 1, Science with Elena Ruiz'],
      ['No teacher', false, 'Period 2: no teacher yet'],
    ])
    expect(classWall(input({ find: 'dale orr' })).found!.words).toBe('Dale orr: 2 lessons today')
    expect(classWall(input({ find: 'grade 6 b' })).found!.words).toBe('Grade 6 b: 3 lessons today')
    expect(classWall(input({ find: '  ' })).found).toBeUndefined()
  })

  it('counts no lesson as on now on another day', () => {
    expect(classWall(input({ find: 'science', now: -Infinity })).found).toEqual({ words: 'Science: 2 lessons' })
    expect(classWall(input({ now: Infinity })).periods.every((period) => period.state === 'past')).toBe(true)
  })

  it('leaves out a lesson in a period the bell doesn’t have', () => {
    const wall = classWall(input({ lessons: [...lessons, lesson('6a', 'p9', 'Science', 'Elena Ruiz', { mark: 'noTeacher' })], find: 'science' }))
    expect(wall.rows[0]!.cells).toHaveLength(2)
    expect(wall.found!.words).toBe('Science: 2 lessons today')
  })
})

describe('openPeriod', () => {
  it('puts a class with no teacher first, then the rest in one sentence', () => {
    const open = openPeriod(input(), 'p2')!
    expect(open.count).toBe(3)
    expect(open.exceptions.map((line) => [line.className, line.who, line.what])).toEqual([
      ['Grade 6 A', 'Paige Lawson isn’t in yet', 'No teacher yet'],
      ['Grade 10 B', 'Walter Lawson, covering', 'Covering for Ryan Doyle'],
    ])
    expect(open.sentence).toBe('The other 1 class has its teacher.')
    expect(open.rest.map((line) => [line.className, line.who])).toEqual([['6 B', 'Dale']])
  })

  it('speaks of a period that is over in the past, and follows Find', () => {
    expect(openPeriod(input(), 'p1')!.sentence).toBe('The other 2 classes were taught and marked.')
    const found = openPeriod(input({ find: 'science' }), 'p2')!
    expect([found.count, found.exceptions.length, found.sentence]).toEqual([1, 1, ''])
  })

  it('opens no break and no period the bell doesn’t have', () => {
    expect(openPeriod(input(), 'lunch')).toBeUndefined()
    expect(openPeriod(input(), 'p9')).toBeUndefined()
  })
})
