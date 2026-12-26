import { describe, expect, it } from 'vitest'
import { closedDay } from '../closed-day'

const day = (date: string, isInstructionalDay: boolean, description?: string) => ({
  date, isInstructionalDay, calendarEvents: description ? [{ eventType: 'holiday', description }] : [],
})

describe('closedDay', () => {
  it('names the day and says classes start again tomorrow', () => {
    expect(closedDay([day('2027-02-15', false, 'Presidents’ Day'), day('2027-02-16', true)], '2027-02-15'))
      .toEqual({ name: 'Presidents’ Day', line: 'Classes start again tomorrow, Tuesday, Feb 16.' })
  })

  it('says "on" a later day, and leaves an unnamed day without a name', () => {
    expect(closedDay([day('2027-02-13', false), day('2027-02-16', true)], '2027-02-13'))
      .toEqual({ name: undefined, line: 'Classes start again on Tuesday, Feb 16.' })
  })

  it('promises no day it does not know', () => {
    expect(closedDay([], '2027-02-13').line).toBe('There are no classes today.')
  })
})
