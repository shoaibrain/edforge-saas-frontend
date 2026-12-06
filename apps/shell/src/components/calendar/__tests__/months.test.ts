import { describe, expect, it } from 'vitest'
import { addIsoDays, bsToGregorian, getBsMonthDays } from '@edforge/date-utils'
import { daysOf, monthOf, monthTitle, monthsBetween, termColor } from '../months'

describe('monthOf', () => {
  it('finds the Bikram Sambat month of a day', () => {
    // 28 Nov 2026 is 12 Mangsir 2083; Mangsir 2083 runs 17 Nov – 15 Dec 2026.
    expect(monthOf('2026-11-28', 'bikram_sambat')).toEqual({ key: '2083-08', firstDay: '2026-11-17', lastDay: '2026-12-15' })
  })

  it('finds the Gregorian month of a day, leap February included', () => {
    expect(monthOf('2026-11-28', 'gregorian')).toEqual({ key: '2026-11', firstDay: '2026-11-01', lastDay: '2026-11-30' })
    expect(monthOf('2028-02-10', 'gregorian').lastDay).toBe('2028-02-29')
  })

  it('rejects a value that is not an ISO day', () => {
    expect(() => monthOf('28/11/2026', 'gregorian')).toThrow(RangeError)
  })
})

describe('monthsBetween', () => {
  it('splits a BS school year into its twelve BS months, back to back', () => {
    const start = bsToGregorian(2083, 1, 1)
    const end = bsToGregorian(2083, 12, getBsMonthDays(2083, 12))
    const months = monthsBetween(start, end, 'bikram_sambat')
    expect(months.map((m) => m.key)).toEqual(Array.from({ length: 12 }, (_, i) => `2083-${String(i + 1).padStart(2, '0')}`))
    expect(months[0].firstDay).toBe(start)
    expect(months[11].lastDay).toBe(end)
    months.forEach((month, i) => {
      expect(daysOf(month)).toHaveLength(getBsMonthDays(2083, i + 1))
      if (i > 0) expect(month.firstDay).toBe(addIsoDays(months[i - 1].lastDay, 1))
    })
  })

  it('includes the partial months at both ends', () => {
    const months = monthsBetween('2026-11-28', '2027-01-20', 'bikram_sambat')
    expect(months.map((m) => m.key)).toEqual(['2083-08', '2083-09', '2083-10'])
  })

  it('splits a Gregorian school year into calendar months', () => {
    const months = monthsBetween('2026-08-15', '2027-06-10', 'gregorian')
    expect(months.map((m) => m.key)).toEqual([
      '2026-08', '2026-09', '2026-10', '2026-11', '2026-12',
      '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06',
    ])
    expect(months[0]).toEqual({ key: '2026-08', firstDay: '2026-08-01', lastDay: '2026-08-31' })
    expect(months[5].lastDay).toBe('2027-01-31')
  })

  it('is empty when the range is backwards or unreadable', () => {
    expect(monthsBetween('2027-01-01', '2026-01-01', 'gregorian')).toEqual([])
    expect(monthsBetween('', '2026-01-01', 'bikram_sambat')).toEqual([])
  })
})

describe('termColor', () => {
  it('goes teal, blue, violet, orange and repeats', () => {
    expect([0, 1, 2, 3, 4, 5].map(termColor)).toEqual(['teal', 'blue', 'violet', 'orange', 'teal', 'blue'])
  })
})

describe('monthTitle', () => {
  it('names BS months in English and Nepali with local digits', () => {
    const month = monthOf('2026-11-28', 'bikram_sambat')
    expect(monthTitle(month, 'bikram_sambat', 'en')).toEqual({ name: 'Mangsir', year: '2083' })
    expect(monthTitle(month, 'bikram_sambat', 'ne')).toEqual({ name: 'मंसिर', year: '२०८३' })
  })

  it('names Gregorian months', () => {
    expect(monthTitle(monthOf('2026-11-28', 'gregorian'), 'gregorian', 'en')).toEqual({ name: 'November', year: '2026' })
  })
})
