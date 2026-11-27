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
})
