import { describe, it, expect, vi, afterEach } from 'vitest'
import { addIsoDays, isFuturePaidDate, schoolIsoDate } from './school-date'

describe('schoolIsoDate', () => {
  afterEach(() => vi.useRealTimers())

  it("is the school's date, not the browser's: 19:00 UTC is already tomorrow in Kathmandu", () => {
    const now = new Date('2026-11-12T19:00:00Z') // 13:00 in Chicago, 00:45 next day in Kathmandu
    expect(schoolIsoDate('Asia/Kathmandu', now)).toBe('2026-11-13')
    expect(schoolIsoDate('America/Chicago', now)).toBe('2026-11-12')
    expect(schoolIsoDate('UTC', now)).toBe('2026-11-12')
  })

  it('before 05:45 the UTC date is yesterday in Nepal', () => {
    expect(schoolIsoDate('Asia/Kathmandu', new Date('2026-11-12T18:14:00Z'))).toBe('2026-11-12')
    expect(schoolIsoDate('Asia/Kathmandu', new Date('2026-11-12T18:15:00Z'))).toBe('2026-11-13')
  })

  it("uses the current time by default", () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-31T20:00:00Z'))
    expect(schoolIsoDate('Asia/Kathmandu')).toBe('2027-01-01')
  })

  it("falls back to the browser's day without a usable zone", () => {
    const now = new Date(2026, 10, 12, 10, 0, 0)
    expect(schoolIsoDate(undefined, now)).toBe('2026-11-12')
    expect(schoolIsoDate('', now)).toBe('2026-11-12')
    expect(schoolIsoDate('Not/AZone', now)).toBe('2026-11-12')
  })
})

describe('addIsoDays', () => {
  it('moves across month and year ends', () => {
    expect(addIsoDays('2026-11-13', -6)).toBe('2026-11-07')
    expect(addIsoDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addIsoDays('2026-12-31', 1)).toBe('2027-01-01')
  })
})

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
