import { describe, it, expect } from 'vitest'
import { isFuturePaidDate } from './school-date'

describe('isFuturePaidDate', () => {
  it("refuses only a date after the school's today", () => {
    expect(isFuturePaidDate('2026-11-14', '2026-11-13')).toBe(true)
    expect(isFuturePaidDate('2099-01-01', '2026-11-13')).toBe(true)
    expect(isFuturePaidDate('2026-11-13', '2026-11-13')).toBe(false)
    expect(isFuturePaidDate('2026-10-01', '2026-11-13')).toBe(false)
  })

  it('leaves an empty or partial value to the field', () => {
    expect(isFuturePaidDate('', '2026-11-13')).toBe(false)
    expect(isFuturePaidDate('2026-1', '2026-11-13')).toBe(false)
  })
})
