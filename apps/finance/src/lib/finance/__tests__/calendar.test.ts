import { describe, it, expect } from 'vitest'
import { calendarKind, monthOf, monthKey, parseMonthKey, monthName, monthShort, yearMonths, nextMonth } from '../calendar'

describe('calendar', () => {
  it('follows the school setting, never the country', () => {
    expect(calendarKind('bikram_sambat')).toBe('bs')
    expect(calendarKind('gregorian')).toBe('ad')
    expect(calendarKind(undefined)).toBe('ad')
  })

  it('places dates in BS months at the year edges', () => {
    expect(monthOf('2026-04-14', 'bs')).toEqual({ year: 2083, month: 1 })
    expect(monthOf('2027-04-13', 'bs')).toEqual({ year: 2083, month: 12 })
    expect(monthOf('2027-04-14', 'bs')).toEqual({ year: 2084, month: 1 })
    expect(monthOf('2026-11-20T10:00:00Z', 'bs')).toEqual({ year: 2083, month: 8 })
  })

  it('places dates in Gregorian months for a GENERIC school', () => {
    expect(monthOf('2026-11-20', 'ad')).toEqual({ year: 2026, month: 11 })
  })

  it('names months in English and Nepali', () => {
    expect(monthName({ year: 2083, month: 8 }, 'bs')).toBe('Mangsir')
    expect(monthName({ year: 2026, month: 11 }, 'ad')).toBe('November')
    expect(monthName({ year: 2083, month: 1 }, 'bs', 'ne')).not.toBe('Baishakh')
  })

  it('gives the month strip short labels from the one names table, so they fit at 1024 (L-19)', () => {
    expect([1, 2, 3].map((month) => monthShort({ year: 2083, month }, 'bs'))).toEqual(['Bai', 'Jes', 'Asa'])
    expect(monthShort({ year: 2083, month: 6 }, 'bs')).toBe('Asw')
    expect(monthShort({ year: 2026, month: 11 }, 'ad')).toBe('Nov')
    expect(monthShort({ year: 2083, month: 6 }, 'bs', 'ne')).toBe('असोज')
  })

  it('round-trips month keys and rejects bad ones', () => {
    expect(monthKey({ year: 2083, month: 8 })).toBe('2083-08')
    expect(parseMonthKey('2083-08')).toEqual({ year: 2083, month: 8 })
    expect(parseMonthKey('2083-13')).toBeNull()
    expect(parseMonthKey('mangsir')).toBeNull()
  })

  it('lists twelve months from the year start, across the year end', () => {
    const months = yearMonths('2026-04-14', 'bs')
    expect(months).toHaveLength(12)
    expect(months[0]).toEqual({ year: 2083, month: 1 })
    expect(months[11]).toEqual({ year: 2083, month: 12 })
    expect(yearMonths('2026-09-01', 'ad')[11]).toEqual({ year: 2027, month: 8 })
    expect(nextMonth({ year: 2083, month: 12 })).toEqual({ year: 2084, month: 1 })
  })
})

import { adShort, dayLabel } from '../calendar'

describe('day labels', () => {
  it('reads a BS day first, then the month name and year, and the AD day beneath in short', () => {
    expect(dayLabel('2026-11-24', 'bs')).toBe('8 Mangsir 2083')
    expect(adShort('2026-11-24')).toBe('Nov 24')
    expect(dayLabel('2026-11-24', 'ad')).toBe('November 24, 2026')
  })

  it('writes the whole day in Nepali, digits too', () => {
    expect(dayLabel('2026-11-24', 'bs', 'ne')).toBe('८ मंसिर २०८३')
    expect(adShort('2026-11-24', 'ne')).toMatch(/२४/)
    expect(dayLabel('2026-11-24', 'ad', 'ne')).toMatch(/२०२६/)
  })
})

describe('dates the converter can not read', () => {
  it('never throws: out-of-range or unreadable days fall back to Gregorian or a dash', async () => {
    const { monthOf, dayLabel } = await import('../calendar')
    expect(monthOf('2099-01-01', 'bs')).toEqual({ year: 2099, month: 1 })
    expect(dayLabel('2099-01-01', 'bs')).toBe('January 1, 2099')
    expect(dayLabel('not-a-date', 'bs')).toBe('—')
  })
})
