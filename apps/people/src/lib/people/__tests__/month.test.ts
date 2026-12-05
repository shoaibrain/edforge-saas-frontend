import { describe, expect, it } from 'vitest'
import { dayNumber, monthLabel, schoolMonthOf, shiftMonth } from '..'

describe('school month', () => {
  it('reads a Gregorian month', () => {
    const m = schoolMonthOf('2026-11-27', 'ad')
    expect([m.from, m.to, m.days.length]).toEqual(['2026-11-01', '2026-11-30', 30])
    expect(monthLabel(m)).toBe('November 2026')
    expect(shiftMonth(m, 1)).toBe('2026-12-01')
    expect(shiftMonth(m, -1)).toBe('2026-10-31')
  })

  it('reads the Bikram Sambat month around a day, its first day numbered 1', () => {
    const m = schoolMonthOf('2026-11-27', 'bs')
    expect(m.kind).toBe('bs')
    expect(m.from <= '2026-11-27' && m.to >= '2026-11-27').toBe(true)
    expect(dayNumber(m.from, 'bs')).toBe(1)
    expect(m.days.length).toBeGreaterThanOrEqual(29)
    expect(m.days.length).toBeLessThanOrEqual(32)
    expect(monthLabel(m)).toMatch(/^Mangsir \d{4}$/)
    expect(schoolMonthOf(shiftMonth(m, 1), 'bs').month).toBe(m.month === 12 ? 1 : m.month + 1)
  })

  it('names the exact Bikram Sambat month, the same in every time zone', () => {
    const mangsir = schoolMonthOf('2026-11-27', 'bs')
    expect([mangsir.year, mangsir.month, mangsir.from, mangsir.to]).toEqual([2083, 8, '2026-11-17', '2026-12-15'])
    expect(dayNumber('2026-11-24', 'bs')).toBe(8)
    const baishakh = schoolMonthOf('2026-04-14', 'bs')
    expect([baishakh.year, baishakh.month, baishakh.from]).toEqual([2083, 1, '2026-04-14'])
    expect(monthLabel(baishakh, 'ne')).toBe('बैशाख 2083')
  })

  it('keys a UTC-midnight timestamp by its calendar day', () => {
    expect(schoolMonthOf('2026-11-17T00:00:00.000Z', 'bs').from).toBe('2026-11-17')
    expect(dayNumber('2026-11-17T00:00:00Z', 'bs')).toBe(1)
  })

  it('reads a day outside BS 2000–2090 as a Gregorian month', () => {
    const m = schoolMonthOf('1900-02-10', 'bs')
    expect([m.kind, m.from, m.to]).toEqual(['ad', '1900-02-01', '1900-02-28'])
  })
})
