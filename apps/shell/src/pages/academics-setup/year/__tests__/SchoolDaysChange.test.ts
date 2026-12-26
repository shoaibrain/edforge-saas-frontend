import { describe, expect, it } from 'vitest'
import type { Ledger, PlanTerm } from '../plan'
import { defaultStart, sameWeek, weekChangeBody, weekEffect } from '../weekChange'

const MON_FRI = [1, 2, 3, 4, 5]
const MON_THU = [1, 2, 3, 4]

// 2027-03-01 is a Monday; March 5 and 12 are Fridays, March 12 a holiday.
const day = (date: string, open: boolean, reason?: string) => ({ date, isInstructionalDay: open, ...(reason ? { reason } : {}) })
const LEDGER: Ledger = {
  instructionalDays: 4,
  months: [],
  days: [
    day('2027-02-26', true),
    day('2027-03-01', true),
    day('2027-03-05', true),
    day('2027-03-06', false, 'weekend'),
    day('2027-03-12', false, 'holiday'),
    day('2027-03-15', true),
  ],
}
const TERM: PlanTerm = { id: 's', name: 'Spring term', start: '2027-03-01', end: '2027-06-11', examStart: '2027-06-01', examEnd: '2027-06-08' }

describe('a school week that changes on a date', () => {
  it('sends the week in order with its start date', () => {
    expect(weekChangeBody([4, 1, 1, 2], '2027-03-01')).toEqual({ schoolDays: [1, 2, 4], schoolDaysFrom: '2027-03-01' })
    expect(sameWeek([5, 1], [1, 5])).toBe(true)
  })

  it('offers the next term’s first day, else tomorrow', () => {
    expect(defaultStart([TERM], '2027-02-10', '2028-02-11')).toBe('2027-03-01')
    expect(defaultStart([TERM], '2027-03-01', '2028-03-01')).toBe('2027-03-02')
  })

  it('counts only days from the date, and leaves holidays where they are', () => {
    const effect = weekEffect(LEDGER, [TERM], MON_FRI, MON_THU, '2027-03-01')
    expect(effect.stopping).toEqual([{ weekday: 5, days: 1 }])
    expect(effect.term).toEqual({ name: 'Spring term', before: 3, after: 2 })
    expect(effect.year).toEqual({ before: 4, after: 3 })
    expect(effect.exam).toEqual({ term: 'Spring term', start: '2027-06-01', end: '2027-06-08', day: '2027-06-04' })
  })

  it('counts a weekly day off that becomes a school day', () => {
    const effect = weekEffect(LEDGER, [TERM], MON_FRI, [1, 2, 3, 4, 5, 6], '2027-03-01')
    expect(effect.starting).toEqual([{ weekday: 6, days: 1 }])
    expect(effect.year).toEqual({ before: 4, after: 5 })
  })

  it('says no figures when the calendar was not read', () => {
    const effect = weekEffect(undefined, [], MON_FRI, MON_THU, '2027-03-01')
    expect(effect.term).toBeNull()
    expect(effect.year).toBeNull()
  })
})
