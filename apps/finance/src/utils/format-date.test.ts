import { describe, it, expect, beforeAll } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { formatDate, formatDateAd, formatDateAdBs, formatDateDual, formatDateMedium, formatDateTime, formatTime, tenantIsoDay } from './format-date'
import { adSubOf } from '../components/billing/invoice-detail/invoice-detail-utils'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'

const BASE_SETTINGS: ResolvedSettings = {
  currency: 'USD',
  timezone: 'UTC',
  dateFormat: 'MM/DD/YYYY',
  timeFormat: '12h',
  calendarSystem: 'gregorian',
  enableDualDateDisplay: false,
  numberFormat: 'international',
  locale: 'en-US',
  weekStartsOn: 'sunday',
}

describe('formatDate', () => {
  it('formats with en-US locale and MM/DD/YYYY', () => {
    const result = formatDate('2026-03-18', { ...BASE_SETTINGS, locale: 'en-US', dateFormat: 'MM/DD/YYYY' })
    expect(result).toBe('03/18/2026')
  })

  it('formats with en-GB locale and DD/MM/YYYY', () => {
    const result = formatDate('2026-03-18', { ...BASE_SETTINGS, locale: 'en-GB', dateFormat: 'DD/MM/YYYY' })
    expect(result).toBe('18/03/2026')
  })

  it('returns em-dash for null', () => {
    expect(formatDate(null, BASE_SETTINGS)).toBe('\u2014')
  })

  it('returns em-dash for invalid date', () => {
    expect(formatDate('not-a-date', BASE_SETTINGS)).toBe('\u2014')
  })
})

describe('formatDateDual', () => {
  it('shows dual format for bikram_sambat with enableDualDateDisplay', () => {
    const settings: ResolvedSettings = {
      ...BASE_SETTINGS,
      calendarSystem: 'bikram_sambat',
      enableDualDateDisplay: true,
      locale: 'en-GB',
      dateFormat: 'DD/MM/YYYY',
    }
    const result = formatDateDual('2026-03-18', settings)
    expect(result).toContain('(BS:')
  })

  it('shows single format for gregorian calendar', () => {
    const settings: ResolvedSettings = {
      ...BASE_SETTINGS,
      calendarSystem: 'gregorian',
      enableDualDateDisplay: false,
    }
    const result = formatDateDual('2026-03-18', settings)
    expect(result).not.toContain('(BS:')
  })

  it('shows single format when enableDualDateDisplay is false', () => {
    const settings: ResolvedSettings = {
      ...BASE_SETTINGS,
      calendarSystem: 'bikram_sambat',
      enableDualDateDisplay: false,
    }
    const result = formatDateDual('2026-03-18', settings)
    expect(result).not.toContain('(BS:')
  })
})

describe('formatDateTime', () => {
  it('formats with Asia/Kathmandu timezone', () => {
    const settings: ResolvedSettings = {
      ...BASE_SETTINGS,
      timezone: 'Asia/Kathmandu',
      locale: 'en-US',
      timeFormat: '24h',
    }
    // UTC midnight should be 05:45 in Kathmandu
    const result = formatDateTime('2026-03-18T00:00:00Z', settings)
    expect(result).toBe('03/18/2026, 05:45')
  })

  it('formats with America/New_York timezone', () => {
    const settings: ResolvedSettings = {
      ...BASE_SETTINGS,
      timezone: 'America/New_York',
      locale: 'en-US',
      timeFormat: '24h',
    }
    // UTC midnight is 20:00 previous day in New York (March = EDT, UTC-4)
    const result = formatDateTime('2026-03-18T00:00:00Z', settings)
    // The previous day, in New York's day and the tenant's format.
    expect(result).toBe('03/17/2026, 20:00')
  })
})

describe('formatTime (FIN-8.6)', () => {
  const at = '2026-11-12T19:05:00.000Z'
  it("uses the tenant's time zone and 12h clock, not the device's", () => {
    expect(formatTime(at, { ...BASE_SETTINGS, locale: 'en-US', timezone: 'Asia/Kathmandu', timeFormat: '12h' })).toBe('12:50 AM')
  })
  it('uses a 24h clock when the tenant does', () => {
    expect(formatTime(at, { ...BASE_SETTINGS, locale: 'en-GB', timezone: 'Asia/Kathmandu', timeFormat: '24h' })).toBe('00:50')
  })
  it('shows a dash for a missing or unparsable value', () => {
    expect(formatTime(null, BASE_SETTINGS)).toBe('\u2014')
    expect(formatTime('not a date', BASE_SETTINGS)).toBe('\u2014')
  })
})

describe('tenant date format per setting (FIN-8.6)', () => {
  it.each([
    ['DD/MM/YYYY', '13/11/2026'],
    ['MM/DD/YYYY', '11/13/2026'],
    ['YYYY-MM-DD', '2026-11-13'],
    ['YYYY/MM/DD', '2026/11/13'],
    // An unrecognised format falls back to ISO, never to a reordered day and month.
    ['D.M.YYYY', '2026-11-13'],
    ['', '2026-11-13'],
  ] as const)('%s', (dateFormat, expected) => {
    expect(formatDate('2026-11-13', { ...BASE_SETTINGS, dateFormat })).toBe(expected)
  })
})

describe('Bikram Sambat date of a timestamp names the tenant day (FIN-8.6)', () => {
  const pabson: ResolvedSettings = {
    ...BASE_SETTINGS,
    timezone: 'Asia/Kathmandu',
    dateFormat: 'YYYY-MM-DD',
    calendarSystem: 'bikram_sambat',
    enableDualDateDisplay: true,
  }

  // 20:00 UTC on 12 Nov is 01:45 on 13 Nov in Kathmandu: BS 2083/07/27.
  it('takes the BS date from the tenant day, not the device day', () => {
    expect(tenantIsoDay('2026-11-12T20:00:00Z', pabson)).toBe('2026-11-13')
    expect(formatDateDual('2026-11-12T20:00:00Z', pabson)).toBe('2026-11-13 (BS: 2083/07/27)')
    expect(formatDate('2026-11-12T20:00:00Z', pabson)).toBe('27 Kartik 2083')
    expect(adSubOf('2026-11-12T20:00:00Z', pabson)).toBe('2026-11-13')
  })

  it('leaves a date-only value on its own day', () => {
    expect(tenantIsoDay('2026-11-12', pabson)).toBe('2026-11-12')
    expect(formatDateDual('2026-11-12', pabson)).toBe('2026-11-12 (BS: 2083/07/26)')
  })
})

describe('an unknown tenant time zone falls back to UTC (FIN-8.6)', () => {
  const bad: ResolvedSettings = { ...BASE_SETTINGS, timezone: 'Not/AZone', dateFormat: 'DD/MM/YYYY', timeFormat: '24h' }

  it('formats instead of throwing', () => {
    expect(formatDate('2026-11-12T20:00:00Z', bad)).toBe('12/11/2026')
    expect(formatTime('2026-11-12T20:00:00Z', bad)).toBe('20:00')
    expect(formatDateTime('2026-11-12T20:00:00Z', bad)).toBe('12/11/2026, 20:00')
  })
})

describe('formatDate of a timestamp is the tenant day (FIN-8.6)', () => {
  it('moves 20:00 UTC on the 12th to the 13th for a Kathmandu tenant', () => {
    const settings: ResolvedSettings = { ...BASE_SETTINGS, timezone: 'Asia/Kathmandu', dateFormat: 'DD/MM/YYYY' }
    expect(formatDate('2026-11-12T20:00:00Z', settings)).toBe('13/11/2026')
  })
})

describe('a date outside the BS range is never shown as a BS date (FIN-AG.13)', () => {
  const pabson: ResolvedSettings = {
    ...BASE_SETTINGS,
    dateFormat: 'YYYY-MM-DD',
    calendarSystem: 'bikram_sambat',
    enableDualDateDisplay: true,
  }

  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it.each(['2083-07-23', '1900-01-01', '2034-04-14'])('%s shows the AD date and the marker', (iso) => {
    const shown = formatDateDual(iso, pabson)
    expect(shown).toBe(`${iso} (BS: outside the supported calendar range)`)
    expect(shown).not.toContain('2000/01/01')
    expect(adSubOf(iso, pabson)).toBeNull()
    expect(formatDate(iso, pabson)).toMatch(/ AD$/)
  })

  it('still converts the last supported day', () => {
    expect(formatDateDual('2034-04-13', pabson)).toBe('2034-04-13 (BS: 2090/12/30)')
  })
})

describe('formatDateMedium', () => {
  it('spells the month out so day and month cannot be swapped', () => {
    const ad = { ...BASE_SETTINGS, calendarSystem: 'gregorian', dateFormat: 'DD/MM/YYYY', enableDualDateDisplay: false } as ResolvedSettings
    expect(formatDateMedium('2027-01-09', ad)).toEqual({ primary: 'Jan 9, 2027', secondary: null })
  })

  it('leads with the BS day on a BS school and keeps the AD day as the secondary text', () => {
    const bs = { ...BASE_SETTINGS, calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY', enableDualDateDisplay: true } as ResolvedSettings
    const shown = formatDateMedium('2027-01-09', bs)
    expect(shown.primary).toMatch(/Poush 2083/)
    expect(shown.secondary).toBe('Jan 9, 2027')
  })

  it('shows a dash for a missing date', () => {
    expect(formatDateMedium(null, BASE_SETTINGS).primary).toBe('\u2014')
  })
})

describe('formatDate follows the school calendar', () => {
  const bs: ResolvedSettings = { ...BASE_SETTINGS, timezone: 'Asia/Kathmandu', dateFormat: 'MM/DD/YYYY', calendarSystem: 'bikram_sambat', enableDualDateDisplay: false }

  it('reads as Bikram Sambat on a Bikram Sambat school', () => {
    expect(formatDate('2026-04-14', bs)).toBe('1 Baishakh 2083')
    expect(formatDateTime('2026-04-13T20:00:00Z', { ...bs, timeFormat: '24h' })).toBe('1 Baishakh 2083, 01:45')
    expect(formatDate('not a date', bs)).toBe('—')
  })

  it('keeps the Gregorian date where the text names it', () => {
    expect(formatDateAd('2026-04-14', bs)).toBe('04/14/2026')
    expect(formatDateAdBs('2026-04-14', bs)).toBe('04/14/2026 (BS: 2083/01/01)')
  })
})
