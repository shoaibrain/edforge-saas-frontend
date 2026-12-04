import { describe, expect, it } from 'vitest'
import { bsToGregorian, getBsMonthDays, gregorianToBs } from '@aibrains/shared-types'
import { addIsoDays } from '@edforge/date-utils'
import { pabsonTermDates } from '../pabson-terms'

const bsYearBounds = (year: number) => [bsToGregorian(year, 1, 1), bsToGregorian(year, 12, getBsMonthDays(year, 12))] as const

describe('pabsonTermDates', () => {
  it('starts each term on the 1st of its first BS month and ends it on the last day of its third', () => {
    const [start, end] = bsYearBounds(2082)
    const terms = pabsonTermDates(start, end)!
    expect(terms.map((t) => t.key)).toEqual(['first', 'second', 'third', 'fourth'])
    expect(terms.map((t) => gregorianToBs(t.beginDate))).toEqual([
      { year: 2082, month: 1, day: 1 },
      { year: 2082, month: 4, day: 1 },
      { year: 2082, month: 7, day: 1 },
      { year: 2082, month: 10, day: 1 },
    ])
    expect(terms.map((t) => gregorianToBs(t.endDate))).toEqual([
      { year: 2082, month: 3, day: getBsMonthDays(2082, 3) },
      { year: 2082, month: 6, day: getBsMonthDays(2082, 6) },
      { year: 2082, month: 9, day: getBsMonthDays(2082, 9) },
      { year: 2082, month: 12, day: getBsMonthDays(2082, 12) },
    ])
  })

  it('leaves no gap and no overlap between terms', () => {
    const [start, end] = bsYearBounds(2083)
    const terms = pabsonTermDates(start, end)!
    for (let i = 1; i < terms.length; i++) expect(terms[i].beginDate).toBe(addIsoDays(terms[i - 1].endDate, 1))
    expect(terms.map((t) => t.descriptor)).toEqual(['first_quarter', 'second_quarter', 'third_quarter', 'fourth_quarter'])
  })

  it('keeps the first term from starting before the year and the last from ending after it', () => {
    const start = bsToGregorian(2082, 1, 10)
    const end = bsToGregorian(2082, 12, 20)
    const terms = pabsonTermDates(start, end)!
    expect(terms[0].beginDate).toBe(start)
    expect(terms[3].endDate).toBe(end)
    expect(gregorianToBs(terms[1].beginDate)).toEqual({ year: 2082, month: 4, day: 1 })
  })

  it('maps a year that opens in late Chaitra to the BS year it mostly falls in', () => {
    const start = bsToGregorian(2081, 12, 25)
    const end = bsToGregorian(2082, 12, getBsMonthDays(2082, 12))
    const terms = pabsonTermDates(start, end)!
    expect(terms[0].beginDate).toBe(start)
    expect(gregorianToBs(terms[0].endDate)).toEqual({ year: 2082, month: 3, day: getBsMonthDays(2082, 3) })
  })

  it('drops terms that fall outside a short year', () => {
    const terms = pabsonTermDates(bsToGregorian(2082, 1, 1), bsToGregorian(2082, 5, 15))!
    expect(terms.map((t) => t.key)).toEqual(['first', 'second'])
    expect(terms[1].endDate).toBe(bsToGregorian(2082, 5, 15))
  })

  it('returns null for missing, reversed or unsupported dates', () => {
    expect(pabsonTermDates('', '2026-04-13')).toBeNull()
    expect(pabsonTermDates('2027-04-13', '2026-04-14')).toBeNull()
    expect(pabsonTermDates('1900-01-01', '1900-12-31')).toBeNull()
  })
})
