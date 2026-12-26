import { describe, expect, it } from 'vitest'
import { clockLabel, dayLabel, isOverdue, sheetLine } from '../pass-words'

const zone = 'America/Denver'

describe('when someone out on a pass is due back', () => {
  it('says the hour, and the minutes only off the hour', () => {
    expect(clockLabel('2027-02-12T00:00:00.000Z', 'en-US', zone)).toBe('5\u00a0PM')
    expect(clockLabel('2027-02-12T00:30:00.000Z', 'en-US', zone)).toBe('5:30\u00a0PM')
  })
  it('names the day against the school date, not the UTC one', () => {
    expect(dayLabel('2027-02-11T00:00:00.000Z', '2027-02-10', 'en-US', zone, 'tomorrow')).toBe('')
    expect(dayLabel('2027-02-12T00:00:00.000Z', '2027-02-10', 'en-US', zone, 'tomorrow')).toBe('tomorrow')
    expect(dayLabel('2027-02-16T23:00:00.000Z', '2027-02-10', 'en-US', zone, 'tomorrow')).toBe('Tue')
  })
  it('is late only after the time has passed', () => {
    expect(isOverdue('2027-02-11T00:00:00.000Z', Date.parse('2027-02-10T23:59:00.000Z'))).toBe(false)
    expect(isOverdue('2027-02-11T00:00:00.000Z', Date.parse('2027-02-11T03:00:00.000Z'))).toBe(true)
  })
})

describe('sheetLine', () => {
  it('says when the sheet was opened only where that is known', () => {
    expect(sheetLine('Girls’ residence', 'Wednesday')).toBe('Girls’ residence · Wednesday')
    expect(sheetLine('Girls’ residence', 'Wednesday', 'opened 8:00 PM')).toBe('Girls’ residence · Wednesday · opened 8:00 PM')
  })
})
