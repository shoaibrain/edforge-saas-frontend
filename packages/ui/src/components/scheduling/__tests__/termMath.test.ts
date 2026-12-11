import { describe, expect, it } from 'vitest'
import { moveTermBoundary, splitYear, termOfMonth, termRange, type TermSpan } from '..'

const three: TermSpan[] = [
  { id: 'a', name: 'First term', startMonth: 1, endMonth: 4 },
  { id: 'b', name: 'Second term', startMonth: 5, endMonth: 8 },
  { id: 'c', name: 'Final term', startMonth: 9, endMonth: 12 },
]

describe('termMath', () => {
  it('splits the year into whole-month presets', () => {
    expect(splitYear(['A', 'B', 'C']).map((t) => [t.startMonth, t.endMonth])).toEqual([[1, 4], [5, 8], [9, 12]])
    expect(splitYear(['A', 'B']).map((t) => [t.startMonth, t.endMonth])).toEqual([[1, 6], [7, 12]])
    expect(splitYear(['A', 'B', 'C', 'D']).map((t) => [t.startMonth, t.endMonth])).toEqual([[1, 3], [4, 6], [7, 9], [10, 12]])
    expect(splitYear(['A']).map((t) => [t.startMonth, t.endMonth])).toEqual([[1, 12]])
    expect(splitYear(['A', 'B', 'C', 'D', 'E'])).toHaveLength(4)
  })

  it('moves a boundary and keeps the next term touching', () => {
    const next = moveTermBoundary(three, 0, -1)
    expect(next.map((t) => [t.startMonth, t.endMonth])).toEqual([[1, 3], [4, 8], [9, 12]])
    expect(moveTermBoundary(next, 1, 2).map((t) => [t.startMonth, t.endMonth])).toEqual([[1, 3], [4, 10], [11, 12]])
    expect(three[0]!.endMonth).toBe(4)
  })

  it('never leaves a term empty', () => {
    expect(moveTermBoundary(three, 0, -10)[0]).toMatchObject({ startMonth: 1, endMonth: 1 })
    const pushed = moveTermBoundary(three, 1, 10)
    expect(pushed[1]).toMatchObject({ startMonth: 5, endMonth: 11 })
    expect(pushed[2]).toMatchObject({ startMonth: 12, endMonth: 12 })
    expect(moveTermBoundary(three, 2, 1)).toEqual(three)
  })

  it('maps each month to its term', () => {
    expect(termOfMonth(three)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2])
    expect(termOfMonth([{ id: 'x', name: 'X', startMonth: 3, endMonth: 4 }])).toEqual([-1, -1, 0, 0, -1, -1, -1, -1, -1, -1, -1, -1])
  })

  it('gives BS and AD ranges for 2083', () => {
    expect(termRange(2083, three[0]!)).toEqual({
      from: { year: 2083, month: 1, day: 1 },
      to: { year: 2083, month: 4, day: 31 },
      fromAD: '2026-04-14',
      toAD: '2026-08-16',
    })
    expect(termRange(2083, three[1]!).to).toEqual({ year: 2083, month: 8, day: 29 })
    expect(termRange(2083, three[2]!)).toMatchObject({ fromAD: '2026-12-16', toAD: '2027-04-13', to: { day: 30 } })
  })
})
