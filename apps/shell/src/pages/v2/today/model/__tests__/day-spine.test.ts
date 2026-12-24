import { describe, expect, it } from 'vitest'
import { daySpine, foldQuiet } from '../day-spine'

const p = (id: string, start: string, end: string, type = 'instructional', set?: string) => ({
  periodId: id,
  classPeriodName: id,
  startTime: start,
  endTime: end,
  periodType: type,
  ...(set ? { periodSet: set } : {}),
})
const day = [
  p('Period 1', '09:30', '10:15'),
  p('Period 2', '10:15', '11:00'),
  p('Passing', '11:00', '11:00', 'passing'),
  p('Period 3', '11:00', '11:45'),
  p('Break', '11:45', '12:15', 'lunch'),
  p('Period 4', '12:15', '13:00'),
  p('Period 5', '13:00', '13:45'),
  p('Period 6', '13:45', '14:30'),
]

describe('daySpine', () => {
  it('marks past, now with its fill and bell, next, the break, later and home time', () => {
    const rows = daySpine(day, '10:48')
    expect(rows.map((r) => [r.name || r.key, r.st])).toEqual([
      ['Period 1', 'past'],
      ['Period 2', 'now'],
      ['Period 3', 'next'],
      ['Break', 'brk'],
      ['Period 4', 'later'],
      ['Period 5', 'later'],
      ['Period 6', 'later'],
      ['home', 'end'],
    ])
    expect(rows[1].p).toBe(73)
    expect(rows[1].bellIn).toBe(12)
    expect(rows[7].start).toBe('14:30')
  })

  it('before the first bell, the first period is next', () => {
    expect(daySpine(day, '08:00')[0].st).toBe('next')
  })

  it('runs one bell schedule when the school has several', () => {
    const rows = daySpine([p('A1', '09:00', '10:00', 'instructional', 'winter'), p('B1', '10:00', '11:00', 'instructional', 'summer')], '08:00')
    expect(rows.map((r) => r.key)).toEqual(['A1', 'home'])
  })

  it('is empty without timed periods', () => {
    expect(daySpine([], '10:00')).toEqual([])
  })
})

describe('foldQuiet', () => {
  it('folds later periods with nothing on them into one row', () => {
    const rows = foldQuiet(daySpine(day, '10:48'), (r) => r.key === 'Period 6')
    const folded = rows.find((r) => r.through)
    expect(folded).toMatchObject({ name: 'Period 4', through: 'Period 5', start: '12:15', end: '13:45' })
    expect(rows.some((r) => r.key === 'Period 6')).toBe(true)
  })
})
