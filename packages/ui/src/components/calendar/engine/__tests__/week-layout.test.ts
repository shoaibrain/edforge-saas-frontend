import { describe, expect, it } from 'vitest'
import { bandsOf, gridHeight, keepTogether, layoutDay, layoutRuns, yOf, type BellPeriod } from '../index'

const at = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h! * 60 + m!
}
const STARTS = ['9:30', '10:15', '11:00', '12:15', '13:00', '13:45', '14:30', '15:15']
const bell: BellPeriod[] = [
  { id: 'lunch', name: 'Lunch', start: at('11:45'), end: at('12:15'), isBreak: true },
  ...STARTS.map((start, i) => ({ id: `p${i + 1}`, name: `Period ${i + 1}`, start: at(start), end: at(start) + 45 })),
]
const bands = bandsOf(bell)
const entry = (item: string, start: string, end: string) => ({ item, start: at(start), end: at(end) })
const day = (items: ReturnType<typeof entry>[], own: ReturnType<typeof entry>[] = []) => layoutDay({ items, own, bands })
const box = (boxes: ReturnType<typeof day>, item: string) => boxes.find((b) => b.kind !== 'more' && b.item === item)!

describe('the bell (CL-3)', () => {
  it('draws every period the same height, the break thin, with a band before and after school', () => {
    expect(bands.map((b) => [b.kind, b.height])).toEqual([
      ['before', 44], ['period', 60], ['period', 60], ['period', 60], ['break', 30], ['period', 60], ['period', 60], ['period', 60], ['period', 60], ['period', 60], ['after', 76],
    ])
    expect(gridHeight(bands)).toBe(630)
    expect(bands[1]).toMatchObject({ name: 'Period 1', top: 44 })
  })

  it('puts a time at its share of the band it is in, and one off the grid at the nearest edge', () => {
    expect(yOf(at('9:30'), bands)).toBe(44)
    expect(yOf(at('10:48'), bands)).toBe(104 + (33 / 45) * 60)
    expect(yOf(at('5:00'), bands)).toBe(0)
    expect(yOf(at('21:00'), bands)).toBe(630)
  })

  it('has no grid without a timetable', () => {
    expect(bandsOf([])).toEqual([])
    expect(layoutDay({ items: [entry('a', '10:00', '11:00')], bands: [] })).toEqual([])
  })
})

describe('a day (CL-3)', () => {
  it('gives an item alone the whole column, never lower than 26px', () => {
    const [alone] = day([entry('a', '14:45', '15:00')])
    expect(alone).toMatchObject({ across: 1, left: 'calc(0% + 3px)', width: 'calc(100% - 6px)', height: 26, z: 1 })
  })

  it('puts items that start within 30 minutes side by side', () => {
    const boxes = day([entry('drill', '10:00', '10:30'), entry('bike', '10:15', '11:00')])
    expect(box(boxes, 'drill')).toMatchObject({ across: 2, left: 'calc(0% + 3px)', width: 'calc(50% - 6px)' })
    expect(box(boxes, 'bike')).toMatchObject({ across: 2, left: 'calc(50% + 3px)' })
  })

  it('steps a later one in 14px on top, and keeps the words of the one beneath above it', () => {
    const boxes = day([entry('setup', '9:00', '12:00'), entry('mock', '9:30', '11:30')])
    expect(box(boxes, 'setup')).toMatchObject({ z: 1, room: 21 })
    expect(box(boxes, 'mock')).toMatchObject({ z: 2, stacked: true, left: 'calc(0% + 17px)', width: 'calc(100% - 20px)' })
  })

  it('folds a third that starts with two others into "+N" on the second', () => {
    const boxes = day([entry('a', '10:00', '12:00'), entry('b', '10:15', '11:00'), entry('c', '10:20', '11:30'), entry('d', '10:25', '11:15')])
    expect(boxes.filter((b) => b.kind === 'item').map((b) => b.item)).toEqual(['a', 'b'])
    expect(boxes.find((b) => b.kind === 'more')).toMatchObject({ item: 'b', more: ['c', 'd'] })
    expect(box(boxes, 'b').room).toBe(box(boxes, 'b').height - 28)
  })

  it('keeps an own period 60px wide beside a school item, and full width alone', () => {
    const boxes = day([entry('fair', '10:00', '11:00')], [entry('10 A', '10:15', '11:00'), entry('9 B', '13:00', '13:45')])
    expect(box(boxes, '10 A')).toMatchObject({ kind: 'own', width: '60px' })
    expect(box(boxes, '9 B')).toMatchObject({ kind: 'own', width: 'calc(100% - 6px)' })
    expect(box(boxes, 'fair')).toMatchObject({ beside: true, left: '66px', width: 'calc(100% - 69px)' })
  })

  it('shows one school item beside the own periods at a time and folds the next into its "+N"', () => {
    const boxes = day([entry('fair', '9:00', '12:00'), entry('mock', '9:45', '11:30')], [entry('9 B', '9:30', '10:15')])
    expect(boxes.filter((b) => b.kind === 'item').map((b) => b.item)).toEqual(['fair'])
    expect(boxes.find((b) => b.kind === 'more')).toMatchObject({ item: 'fair', more: ['mock'] })
  })
})

describe('all-day runs', () => {
  it('stacks runs in as few lanes as they need, the longest first', () => {
    const runs = layoutRuns([
      { item: 'sick', from: 3, to: 3 },
      { item: 'training', from: 3, to: 5 },
      { item: 'exams', from: 5, to: 5 },
      { item: 'monday', from: 1, to: 1 },
    ])
    expect(runs.map((r) => [r.item, r.lane])).toEqual([['monday', 0], ['training', 0], ['sick', 1], ['exams', 1]])
  })
})

it('holds a number to its word', () => {
  expect(keepTogether('Exams, Grades 9 to 12')).toBe('Exams, Grades\u00a09\u00a0to\u00a012')
  expect(keepTogether('Room 208, 10 A and Assembly')).toBe('Room\u00a0208, 10\u00a0A and Assembly')
})
