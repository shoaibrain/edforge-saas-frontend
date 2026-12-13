import { describe, expect, it } from 'vitest'
import { checkFit, isBreak, lengthOf, moveBoundary, resizeBlock, toMinutes, toTime, type BellBlock } from '../bellMath'

const b = (id: string, startTime: string, endTime: string, periodType = 'class'): BellBlock => ({
  id,
  name: periodType === 'class' ? `Period ${id}` : 'Break',
  startTime,
  endTime,
  periodType,
})

const day = [b('1', '10:00', '10:45'), b('2', '10:45', '11:30'), b('br', '11:30', '12:00', 'lunch'), b('3', '12:00', '12:40')]

describe('bellMath', () => {
  it('converts times and minutes', () => {
    expect(toMinutes('10:45')).toBe(645)
    expect(toTime(645)).toBe('10:45')
    expect(toTime(5)).toBe('00:05')
    expect(lengthOf(day[0]!)).toBe(45)
  })

  it('treats lunch, recess and passing as breaks', () => {
    expect(['lunch', 'recess', 'passing', 'class'].map((periodType) => isBreak({ periodType }))).toEqual([true, true, true, false])
  })

  it('moves a boundary: one block grows, the next shrinks, the rest stay', () => {
    const next = moveBoundary(day, 0, 5)
    expect(next[0]!.endTime).toBe('10:50')
    expect(next[1]!.startTime).toBe('10:50')
    expect(next[1]!.endTime).toBe('11:30')
    expect(next[2]).toBe(day[2])
  })

  it('snaps a boundary to the step and keeps each block at least one step long', () => {
    expect(moveBoundary(day, 0, 7)[0]!.endTime).toBe('10:50')
    const squeezed = moveBoundary(day, 0, 120)
    expect(squeezed[1]!.startTime).toBe('11:25')
    expect(lengthOf(squeezed[1]!)).toBe(5)
    expect(moveBoundary(day, 0, -120)[0]!.endTime).toBe('10:05')
  })

  it('moves the last block’s end on its own', () => {
    expect(moveBoundary(day, 3, 10)[3]!.endTime).toBe('12:50')
  })

  it('resizes a block and shifts every later block', () => {
    const next = resizeBlock(day, '2', 10)
    expect(next[1]).toMatchObject({ startTime: '10:45', endTime: '11:40' })
    expect(next[2]).toMatchObject({ startTime: '11:40', endTime: '12:10' })
    expect(next[3]).toMatchObject({ startTime: '12:10', endTime: '12:50' })
    expect(next[0]).toBe(day[0])
    expect(lengthOf(resizeBlock(day, '1', -100)[0]!)).toBe(5)
  })

  it('allows mixed lengths and reports an exact fit', () => {
    const fit = checkFit(day, '10:00', '12:40')
    expect(fit).toMatchObject({ exact: true, periods: 3, breaks: 1, start: '10:00', end: '12:40', issues: [] })
  })

  it('reports the end against the day, and overlaps and gaps', () => {
    expect(checkFit(day, '10:00', '12:30').issues).toEqual([{ kind: 'endsLate', minutes: 10 }])
    expect(checkFit(day, '09:50', '13:00').issues).toEqual([
      { kind: 'startsLate', minutes: 10 },
      { kind: 'endsEarly', minutes: 20 },
    ])
    const messy = [b('1', '10:00', '10:50'), b('2', '10:45', '11:30'), b('3', '11:40', '12:00')]
    expect(checkFit(messy).issues).toEqual([
      { kind: 'overlap', a: 'Period 1', b: 'Period 2', minutes: 5 },
      { kind: 'gap', a: 'Period 2', b: 'Period 3', minutes: 10 },
    ])
    expect(checkFit(messy).exact).toBe(false)
  })
})
