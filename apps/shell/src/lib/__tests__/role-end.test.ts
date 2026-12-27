import { describe, expect, it } from 'vitest'
import { endOfDay, lastDayOf } from '../role-end'

describe('a role end date', () => {
  it('keeps the day when the end is stored as sent, east or west of UTC', () => {
    expect(lastDayOf(endOfDay('2026-12-31'), 'Asia/Kathmandu')).toBe('2026-12-31')
    expect(lastDayOf(endOfDay('2026-12-31'), 'America/Chicago')).toBe('2026-12-31')
  })

  it("reads an end stored on the school's clock as that school's day", () => {
    expect(lastDayOf('2027-01-01T05:59:59.999Z', 'America/Chicago')).toBe('2026-12-31')
    expect(lastDayOf('2026-12-31T18:14:59.999Z', 'Asia/Kathmandu')).toBe('2026-12-31')
  })

  it('is empty without an end', () => {
    expect(lastDayOf(undefined, 'America/Chicago')).toBe('')
  })
})
