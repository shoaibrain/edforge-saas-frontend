import { describe, expect, it } from 'vitest'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { periodName, periodRange } from '../period-label'

describe('periodRange', () => {
  it('names the dates in the Bikram Sambat calendar for a BS school', () => {
    const settings = { ...SYSTEM_DEFAULTS, calendarSystem: 'bikram_sambat' as const, dateFormat: 'DD/MM/YYYY', timezone: 'Asia/Kathmandu' }
    expect(periodRange({ key: 'thisMonth', from: '2026-11-16', to: '2026-11-24', name: { kind: 'bsMonth', month: 8, year: 2083 } }, settings, 'en')).toBe(
      '1 Mangsir 2083 – 9 Mangsir 2083 · Mangsir 2083',
    )
  })

  it('keeps a Gregorian school on Gregorian dates', () => {
    expect(periodRange({ key: 'lastMonth', from: '2026-10-01', to: '2026-10-31', name: { kind: 'adMonth', month: 10, year: 2026 } }, SYSTEM_DEFAULTS, 'en')).toBe(
      'Oct 1, 2026 – Oct 31, 2026 · October 2026',
    )
  })
})

describe('periodName', () => {
  it('names the academic year and the month in Devanagari digits in Nepali', () => {
    expect(periodName({ key: 'academicYear', from: '2026-04-14', to: '2027-04-13', name: { kind: 'year', name: '2083' } }, 'ne')).toBe('२०८३')
    expect(periodName({ key: 'thisMonth', from: '2026-11-16', to: '2026-11-24', name: { kind: 'bsMonth', month: 8, year: 2083 } }, 'ne')).toMatch(/ २०८३$/)
    expect(periodName({ key: 'academicYear', from: '2026-04-14', to: '2027-04-13', name: { kind: 'year', name: '2083' } }, 'en')).toBe('2083')
  })
})
