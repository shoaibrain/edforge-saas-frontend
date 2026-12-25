import { describe, expect, it } from 'vitest'
import { clockWords, createDates, dayName, listDays, weekDays, weekLine, weekStartOf } from '../dates'

const us = createDates()
const nepali = createDates('bikram_sambat')
const FEB = '2027-02-10'

describe('the school’s dates in words', () => {
  it('reads as the school counts', () => {
    expect([us.day(FEB), us.shortDay(FEB), us.monthYear(FEB), us.weekday(FEB)]).toEqual(['February 10', 'Feb 10', 'February 2027', 'Wednesday, February 10'])
    expect([nepali.day(FEB), nepali.monthYear(FEB)]).toEqual(['27 Magh', 'Magh 2083'])
  })

  it('writes a shared month and year once', () => {
    expect(us.span('2027-02-08', '2027-02-12')).toBe('February 8 to 12, 2027')
    expect(us.span('2027-02-28', '2027-03-04')).toBe('February 28 to March 4, 2027')
    expect(us.span('2026-12-28', '2027-01-01')).toBe('December 28, 2026 to January 1, 2027')
    expect(us.span(FEB, FEB)).toBe('February 10, 2027')
    expect(us.schoolYear('2026-08-24', '2027-06-11')).toBe('2026–27')
    expect(us.schoolYear('2027-01-10', '2027-11-30')).toBe('2027')
  })

  it('draws whole weeks around a month and says which days are not its own', () => {
    const weeks = us.monthWeeks(FEB, 0)
    expect(weeks.length % 7).toBe(0)
    expect(weeks[0]).toEqual({ date: '2027-01-31', number: '31', outside: true })
    expect(weeks.filter((day) => !day.outside)).toHaveLength(28)
    expect(us.monthWeeks(FEB, 1)).toHaveLength(28)
  })

  it('names the week by its school days', () => {
    expect(weekLine(us, weekDays(us, FEB, 0, [0, 6]))).toBe('February 8 to 12, 2027')
    expect(weekLine(us, weekDays(us, FEB, 1, []))).toBe('February 8 to 14, 2027')
    expect(weekStartOf('2027-02-14', 1)).toBe('2027-02-08')
  })

  it('heads a list by day: today, tomorrow, one line for a weekend', () => {
    expect([dayName(FEB, FEB), dayName('2027-02-11', FEB), dayName('2027-02-12', FEB)]).toEqual(['Today', 'Tomorrow', 'Friday'])
    const days = (family: boolean) => listDays(us, '2027-02-12', '2027-02-15', { today: FEB, weekend: [0, 6], family }).map((day) => day.closed ?? (day.skip ? 'skip' : day.name))
    expect(days(false)).toEqual(['Friday', 'Saturday', 'skip', 'Monday'])
    expect(days(true)).toEqual(['Friday', 'skip', 'skip', 'Monday'])
  })

  it('writes the clock in twelve hours', () => {
    expect([0, 615, 720, 795].map(clockWords)).toEqual(['12:00 AM', '10:15 AM', '12:00 PM', '1:15 PM'])
  })
})
