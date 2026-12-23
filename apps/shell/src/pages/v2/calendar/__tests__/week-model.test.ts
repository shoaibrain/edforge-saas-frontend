import { describe, expect, it } from 'vitest'
import { clockWords, dayWords, termWeekLine, weekLine, weekOf } from '../week-model'

// Alder Ridge School: Sunday-first week, school Monday to Friday, today Wednesday February 10, 2027.
const SCHOOL = [1, 2, 3, 4, 5]

describe('week model', () => {
  it('draws the seven days of the week from the school’s first weekday, weekends narrow', () => {
    const days = weekOf('2027-02-10', 0, SCHOOL)
    expect(days.map((d) => d.date)).toEqual(['2027-02-07', '2027-02-08', '2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13'])
    expect(days.filter((d) => d.off).map((d) => d.short)).toEqual(['Sun', 'Sat'])
    expect(days[3]).toEqual({ date: '2027-02-10', short: 'Wed', number: '10', weekday: 'Wednesday', label: 'Wednesday, February 10' })
    expect(weekOf('2027-02-10', 1, SCHOOL)[0]!.date).toBe('2027-02-08')
  })

  it('words the school days once, with the year at the end', () => {
    expect(weekLine(weekOf('2027-02-10', 0, SCHOOL))).toBe('February 8 to 12, 2027')
    expect(weekLine(weekOf('2027-03-03', 0, SCHOOL))).toBe('March 1 to 5, 2027')
    expect(weekLine(weekOf('2027-02-02', 0, SCHOOL))).toBe('February 1 to 5, 2027')
    expect(weekLine(weekOf('2026-12-30', 0, SCHOOL))).toBe('December 28, 2026 to January 1, 2027')
    expect(weekLine(weekOf('2027-04-01', 0, SCHOOL))).toBe('March 29 to April 2, 2027')
  })

  it('names the week of the term, and nothing outside one', () => {
    expect(termWeekLine({ name: 'Winter term', week: 9 })).toBe('Week 9 of winter term')
    expect(termWeekLine(null)).toBeNull()
  })

  it('says times and days as the school does', () => {
    expect(clockWords(9 * 60 + 30)).toBe('9:30 AM')
    expect(clockWords(12 * 60)).toBe('12:00 PM')
    expect(clockWords(15 * 60 + 15)).toBe('3:15 PM')
    expect(dayWords('2027-02-10')).toBe('Wednesday, February 10')
    expect(dayWords('2027-02-10', '2027-02-12')).toBe('Wednesday, February 10 to Friday, February 12')
  })
})
