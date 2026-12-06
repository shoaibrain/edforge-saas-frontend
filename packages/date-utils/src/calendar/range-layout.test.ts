import { describe, expect, it } from 'vitest'
import { bsMonthMatrix, bsRange, layoutAllDay, rangeKey, schoolWeek } from '.'

describe('bsRange', () => {
  it('covers a 32-day month (Ashadh 2083)', () => {
    expect(bsRange(2083, 3)).toEqual({ start: '2026-06-15', end: '2026-07-16' })
  })

  it('covers a 29-day month (Poush 2084) across the AD new year', () => {
    expect(bsRange(2084, 9)).toEqual({ start: '2027-12-16', end: '2028-01-13' })
  })

  it('runs a year from 1 Baishakh to the last of Chaitra, meeting the next year with no gap', () => {
    const y2083 = bsRange(2083)
    expect(y2083).toEqual({ start: '2026-04-14', end: bsRange(2083, 12)?.end })
    expect(bsRange(2083, 12)?.end).toBe('2027-04-13')
    expect(bsRange(2084, 1)?.start).toBe('2027-04-14')
    expect(bsRange(2084)?.start).toBe('2027-04-14')
  })

  it('is null outside the converter range', () => {
    expect(bsRange(1999, 1)).toBeNull()
    expect(bsRange(2083, 13)).toBeNull()
    expect(bsRange(2091)).toBeNull()
  })
})

describe('rangeKey', () => {
  it('is stable for a school and range, with optional parts', () => {
    const range = { start: '2026-11-16', end: '2026-12-15' }
    expect(rangeKey('s-1', range)).toBe('s-1|2026-11-16..2026-12-15')
    expect(rangeKey('s-1', range, 'events')).toBe('s-1|2026-11-16..2026-12-15|events')
    expect(rangeKey('s-1', { ...range })).toBe(rangeKey('s-1', range))
    expect(rangeKey('s-2', range)).not.toBe(rangeKey('s-1', range))
  })
})

describe('layoutAllDay', () => {
  const mangsir = bsMonthMatrix(2083, 8, 0)

  it('splits a band across week rows on a Sun–Fri school week (Unit test 3, 2 to 7 Mangsir)', () => {
    expect(schoolWeek([0, 1, 2, 3, 4, 5]).map((d) => d.off)).toEqual([false, false, false, false, false, false, true])
    const [w0, w1] = layoutAllDay([{ id: 'ut3', start: '2026-11-17', end: '2026-11-22' }], mangsir)
    expect(w0.segments).toEqual([
      expect.objectContaining({ column: 2, span: 5, lane: 0, continuesBefore: false, continuesAfter: true }),
    ])
    expect(w1.segments).toEqual([
      expect.objectContaining({ column: 0, span: 1, lane: 0, continuesBefore: true, continuesAfter: false }),
    ])
    expect(w0.lanes).toBe(1)
  })

  it('stacks overlapping items, longer first, and counts the rest as more per day', () => {
    const week = layoutAllDay(
      [
        { id: 'a', start: '2026-11-17' },
        { id: 'b', start: '2026-11-16', end: '2026-11-18' },
        { id: 'c', start: '2026-11-17', end: '2026-11-19' },
        { id: 'd', start: '2026-11-17' },
        { id: 'e', start: '2026-11-20' },
      ],
      mangsir,
      3,
    )[0]
    const byId = Object.fromEntries(week.segments.map((s) => [s.item.id, s]))
    expect(byId.b).toMatchObject({ column: 1, span: 3, lane: 0 })
    expect(byId.c).toMatchObject({ column: 2, span: 3, lane: 1 })
    expect(byId.a.lane).toBe(2)
    expect(byId.e).toMatchObject({ column: 5, lane: 0 })
    expect(byId.d).toBeUndefined()
    expect(week.hidden).toEqual([0, 0, 1, 0, 0, 0, 0])
    expect(week.lanes).toBe(3)
  })

  it('clips items to the grid and spans the Chaitra → Baishakh boundary', () => {
    const chaitra = bsMonthMatrix(2083, 12, 0)
    const lastRow = chaitra[chaitra.length - 1]
    const out = layoutAllDay([{ id: 'ny', start: '2027-04-13', end: '2027-04-16' }, { id: 'old', start: '2020-01-01' }], chaitra)
    const row = out[out.length - 1]
    const seg = row.segments[0]
    expect(lastRow[seg.column].ad).toBe('2027-04-13')
    expect(lastRow[seg.column + seg.span - 1].ad <= '2027-04-16').toBe(true)
    expect(lastRow.some((c) => c.bs.year === 2084 && c.bs.month === 1)).toBe(true)
    expect(out.flatMap((w) => w.segments).filter((s) => s.item.id === 'old')).toHaveLength(0)
  })
})
