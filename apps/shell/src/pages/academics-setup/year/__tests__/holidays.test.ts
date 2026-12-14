import { describe, expect, it } from 'vitest'
import type { CalendarBlockListItemDto } from '@aibrains/shared-types'
import { seedAgainstYear, termsWithCalendarExams, type HolidayBody, type PlanHoliday } from '../holidays'

const seed = (name: string, date: string, endDate?: string): HolidayBody => ({ name, date, ...(endDate && { endDate }), descriptor: 'national_observance', eventType: 'holiday' })
const held = (name: string, date: string, endDate?: string): PlanHoliday => ({ holidayId: name, name, date, ...(endDate && { endDate }), kind: 'federal', descriptor: 'national_observance', eventType: 'holiday' })

describe('the public holiday list against the year (#1070)', () => {
  const year = [held('Dashain break', '2026-10-01', '2026-10-15'), held('Loktantra Day', '2026-04-24'), held('Teej', '2026-08-26')]

  it('never offers a holiday on a day a multi-day break already closes', () => {
    const { add, covered } = seedAgainstYear([seed('Ghatasthapana', '2026-10-03'), seed('Vijaya Dashami', '2026-10-12')], year)
    expect(add).toEqual([])
    expect(covered.map((c) => [c.seed.name, c.by.name])).toEqual([
      ['Ghatasthapana', 'Dashain break'],
      ['Vijaya Dashami', 'Dashain break'],
    ])
  })

  it('treats a holiday the school moved or renamed as already there', () => {
    const { add, covered } = seedAgainstYear([seed('Teej', '2026-08-27'), seed('Loktantra Diwas', '2026-04-24'), seed('New Year', '2026-04-14')], year)
    expect(covered.map((c) => [c.seed.name, c.by.name])).toEqual([
      ['Teej', 'Teej'],
      ['Loktantra Diwas', 'Loktantra Day'],
    ])
    expect(add.map((h) => h.name)).toEqual(['New Year'])
  })

  it('offers a seed break only when none of its days is taken', () => {
    expect(seedAgainstYear([seed('Winter break', '2026-09-28', '2026-10-02')], year).add).toEqual([])
    expect(seedAgainstYear([seed('Winter break', '2026-12-28', '2027-01-05')], year).add).toHaveLength(1)
  })
})

describe("a term's exam week from the calendar (#1070)", () => {
  const block = (startDate: string, endDate: string, blockDescriptor = 'exam_block') => ({ blockId: startDate, blockName: 'Exams', blockDescriptor, startDate, endDate, childEventType: 'non_instructional_day' }) as unknown as CalendarBlockListItemDto
  const term = { id: 't1', name: 'First Term', start: '2026-04-14', end: '2026-08-15' }

  it('shows the exam block inside a term that has no exam week, without saving it on the term', () => {
    const [out] = termsWithCalendarExams([term], [block('2026-07-24', '2026-08-01'), block('2026-07-01', '2026-07-01', 'national_observance')])
    expect(out).toEqual({ ...term, examOnCalendar: { start: '2026-07-24', end: '2026-08-01' } })
  })

  it("keeps the term's own exam week, and shows none when no exam block is inside it", () => {
    const own = { ...term, examStart: '2026-08-01', examEnd: '2026-08-07' }
    expect(termsWithCalendarExams([own], [block('2026-07-24', '2026-08-01')])[0]).toBe(own)
    expect(termsWithCalendarExams([term], [block('2026-09-01', '2026-09-05')])[0]).toEqual(term)
  })
})
