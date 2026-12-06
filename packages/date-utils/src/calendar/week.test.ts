/** §10.2 (#717 CK-03b): BS month lengths, weeks and the year boundary. */
import { describe, expect, it } from 'vitest'
import { getDaysInBSMonth } from '../converter'
import { bsOf } from '../school-date'
import { bsMonthMatrix, bsRange, weekDays } from '.'

describe('BS month lengths (§10.2)', () => {
  it('builds Ashadh 2083 and Ashadh 2084 with 32 days and Poush 2084 with 29', () => {
    expect(getDaysInBSMonth(2083, 3)).toBe(32)
    expect(getDaysInBSMonth(2084, 3)).toBe(32)
    expect(getDaysInBSMonth(2084, 9)).toBe(29)
    for (const [year, month, days] of [
      [2083, 3, 32],
      [2084, 3, 32],
      [2084, 9, 29],
    ] as const) {
      const cells = bsMonthMatrix(year, month).flat()
      expect(cells.filter((c) => c.inMonth)).toHaveLength(days)
      expect(cells.length % 7).toBe(0)
    }
  })

  it('ends Poush 2084 with Magh in the trailing cells, 1 Magh first (N10)', () => {
    // 29 Poush 2084 is Thursday 13 Jan 2028, so a Sunday week trails 1 and 2 Magh.
    const trailing = bsMonthMatrix(2084, 9).flat().slice(-2)
    expect(trailing).toMatchObject([
      { inMonth: false, bs: { year: 2084, month: 10, day: 1 } },
      { inMonth: false, bs: { year: 2084, month: 10, day: 2 } },
    ])
  })

  it('meets Chaitra 2083 and Baishakh 2084 with no gap', () => {
    const chaitra = bsRange(2083, 12)!
    const baishakh = bsRange(2084, 1)!
    const next = new Date(Date.parse(`${chaitra.end}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
    expect(next).toBe(baishakh.start)
  })
})

describe('weekDays', () => {
  it('gives the Sunday-first week of a day', () => {
    expect(weekDays('2026-12-01')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
    expect(weekDays('2026-11-29')[0]).toBe('2026-11-29')
    expect(weekDays('2026-12-01', 1)[0]).toBe('2026-11-30')
  })

  it('crosses the BS year: the week of 1 Baishakh 2084 starts in Chaitra 2083', () => {
    const days = weekDays(bsRange(2084, 1)!.start)
    const bs = days.map((d) => bsOf(d)!)
    expect(bs[0].year).toBe(2083)
    expect(bs[0].month).toBe(12)
    expect(bs.at(-1)!.year).toBe(2084)
    expect(bs.some((b) => b.year === 2084 && b.month === 1 && b.day === 1)).toBe(true)
  })
})
