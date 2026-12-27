import { describe, expect, it } from 'vitest'
import { schoolMonths } from './school-months'

describe('schoolMonths', () => {
  const gregorian = schoolMonths('gregorian')
  const bs = schoolMonths('bikram_sambat')

  it('counts a Gregorian school in Gregorian months', () => {
    expect(gregorian.of('2026-12-26')).toEqual({ year: 2026, month: 12, day: 26 })
    expect(gregorian.iso({ year: 2027, month: 2, day: 28 })).toBe('2027-02-28')
    expect(gregorian.days(2028, 2)).toBe(29)
    expect(gregorian.range(2027, 2)).toEqual({ start: '2027-02-01', end: '2027-02-28' })
    expect(gregorian.range(2027)).toEqual({ start: '2027-01-01', end: '2027-12-31' })
    expect(gregorian.monthName(12, 'en')).toBe('December')
  })

  it('fills the grid with the neighbouring months', () => {
    const weeks = gregorian.matrix(2026, 12)
    expect(weeks).toHaveLength(5)
    expect(weeks[0]![0]).toMatchObject({ ad: '2026-11-29', inMonth: false, weekday: 0 })
    expect(weeks[0]![2]).toMatchObject({ ad: '2026-12-01', inMonth: true, bs: { year: 2026, month: 12, day: 1 } })
    expect(weeks[4]![6]).toMatchObject({ ad: '2027-01-02', inMonth: false })
  })

  it('does not read a Bikram Sambat year as a Gregorian one', () => {
    expect(gregorian.isValid({ year: 2083, month: 9, day: 11 })).toBe(false)
    expect(gregorian.isValid({ year: 2027, month: 2, day: 30 })).toBe(false)
  })

  it('keeps Bikram Sambat as it was', () => {
    const date = bs.of('2026-12-26')!
    expect(date.year).toBe(2083)
    expect(bs.iso(date)).toBe('2026-12-26')
    expect(bs.monthName(date.month, 'en')).toBe('Poush')
  })
})
