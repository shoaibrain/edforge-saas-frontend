/**
 * Bikram Sambat Date Converter Tests
 *
 * Validates AD↔BS conversion accuracy with known date pairs,
 * edge cases, and round-trip consistency.
 */

import { afterEach, describe, it, expect } from 'vitest'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import {
  adToBS,
  bsToAD,
  formatBSDate,
  formatBSShort,
  formatBSLong,
  formatDate,
  toBSString,
  toBSShort,
  isValidBSDate,
  getDaysInBSMonth,
} from './converter'

// Known AD → BS conversion pairs verified against official Nepal calendar
const KNOWN_PAIRS: Array<{ ad: string; bs: { year: number; month: number; day: number } }> = [
  // Epoch
  { ad: '1943-04-14', bs: { year: 2000, month: 1, day: 1 } },
  // Nepal Republic Day: Jestha 15, 2065
  { ad: '2008-05-28', bs: { year: 2065, month: 2, day: 15 } },
  // Nepal Constitution Day: Ashwin 3, 2072
  { ad: '2015-09-20', bs: { year: 2072, month: 6, day: 3 } },
  // New Year 2080
  { ad: '2023-04-14', bs: { year: 2080, month: 1, day: 1 } },
  // New Year 2081
  { ad: '2024-04-13', bs: { year: 2081, month: 1, day: 1 } },
  // Mid-year date
  { ad: '2024-01-15', bs: { year: 2080, month: 10, day: 1 } },
  // End of year (Chaitra)
  { ad: '2024-04-12', bs: { year: 2080, month: 12, day: 30 } },
  // Dashain 2081 (approx Ashwin/Kartik boundary)
  { ad: '2024-10-12', bs: { year: 2081, month: 6, day: 26 } },
  // Recent date — 2025-02-27 (Falgun 2081)
  { ad: '2025-02-27', bs: { year: 2081, month: 11, day: 15 } },
]

describe('adToBS', () => {
  it.each(KNOWN_PAIRS)(
    'converts AD $ad → BS $bs.year/$bs.month/$bs.day',
    ({ ad, bs }) => {
      const result = adToBS(ad)!
      expect(result.year).toBe(bs.year)
      expect(result.month).toBe(bs.month)
      expect(result.day).toBe(bs.day)
    }
  )

  it('handles Date objects', () => {
    const result = adToBS(new Date(2023, 3, 14))! // April 14, 2023
    expect(result.year).toBe(2080)
    expect(result.month).toBe(1)
    expect(result.day).toBe(1)
  })

  it.each(['1940-01-01', '1943-04-13', '2034-04-14', '2034-04-15', '2083-07-23', '2100-01-01'])(
    'returns null for %s, outside the BS range — never BS 2000/01/01',
    (ad) => {
      expect(adToBS(ad)).toBeNull()
    },
  )

  it('converts both ends of the supported range', () => {
    expect(adToBS('1943-04-14')).toEqual({ year: 2000, month: 1, day: 1 })
    // BS 2083 is 365 days (shared-types 0.109+), so the range ends a day earlier.
    expect(adToBS('2034-04-13')).toEqual({ year: 2090, month: 12, day: 30 })
  })

})

describe('bsToAD', () => {
  it.each(KNOWN_PAIRS)(
    'converts BS $bs.year/$bs.month/$bs.day → AD $ad',
    ({ ad, bs }) => {
      const result = bsToAD(bs)
      const expected = new Date(ad + 'T00:00:00')
      // Compare year, month, day (ignore time zone differences)
      expect(result.getFullYear()).toBe(expected.getFullYear())
      expect(result.getMonth()).toBe(expected.getMonth())
      expect(result.getDate()).toBe(expected.getDate())
    }
  )
})

describe('round-trip AD → BS → AD', () => {
  const testDates = [
    '2000-01-01', '2010-06-15', '2015-12-31',
    '2020-02-29', '2023-04-14', '2024-07-20', '2025-01-01',
  ]

  it.each(testDates)('round-trips %s correctly', (adStr) => {
    const bs = adToBS(adStr)!
    const adBack = bsToAD(bs)
    const original = new Date(adStr + 'T00:00:00')
    expect(adBack.getFullYear()).toBe(original.getFullYear())
    expect(adBack.getMonth()).toBe(original.getMonth())
    expect(adBack.getDate()).toBe(original.getDate())
  })
})

describe('formatBSDate', () => {
  it('pads month and day to 2 digits', () => {
    expect(formatBSDate({ year: 2080, month: 1, day: 5 })).toBe('2080/01/05')
    expect(formatBSDate({ year: 2081, month: 12, day: 30 })).toBe('2081/12/30')
  })
})

describe('formatBSShort', () => {
  it('returns MM/DD without padding', () => {
    expect(formatBSShort({ year: 2080, month: 3, day: 7 })).toBe('3/7')
  })
})

describe('formatBSLong', () => {
  it('uses default English month names', () => {
    expect(formatBSLong({ year: 2080, month: 10, day: 15 })).toBe('15 Magh 2080')
  })

  it('accepts custom month names', () => {
    const neNames = ['बैशाख', 'जेठ', 'असार', 'श्रावण', 'भदौ', 'आश्विन', 'कार्तिक', 'मंसिर', 'पुष', 'माघ', 'फाल्गुण', 'चैत']
    expect(formatBSLong({ year: 2080, month: 1, day: 1 }, neNames)).toBe('1 बैशाख 2080')
  })
})

describe('formatDate', () => {
  it('returns "—" for null/undefined', () => {
    expect(formatDate(null)).toBe('—')
    expect(formatDate(undefined)).toBe('—')
  })

  it('returns "—" for invalid dates', () => {
    expect(formatDate('not-a-date')).toBe('—')
  })

  it('formats AD dates by default', () => {
    const result = formatDate('2024-01-15', { calendar: 'ad', format: 'medium' })
    expect(result).toContain('Jan')
    expect(result).toContain('2024')
  })

  it('formats BS dates when calendar=bs', () => {
    const result = formatDate('2023-04-14', { calendar: 'bs', format: 'numeric' })
    expect(result).toBe('2080/01/01')
  })

  it('shows an out-of-range date in AD, marked AD, when calendar=bs', () => {
    expect(formatDate('2083-07-23', { calendar: 'bs', format: 'numeric' })).toBe('07/23/2083 AD')
  })
})

describe('toBSString / toBSShort', () => {
  it('toBSString converts ISO to formatted BS', () => {
    expect(toBSString('2023-04-14')).toBe('2080/01/01')
  })

  it('toBSShort converts ISO to short BS', () => {
    expect(toBSShort('2023-04-14')).toBe('1/1')
  })

  it('both return null outside the BS range', () => {
    expect(toBSString('2083-07-23')).toBeNull()
    expect(toBSShort('1900-01-01')).toBeNull()
  })
})

describe('isValidBSDate', () => {
  it('validates dates within lookup range', () => {
    expect(isValidBSDate({ year: 2080, month: 1, day: 1 })).toBe(true)
    expect(isValidBSDate({ year: 2080, month: 12, day: 30 })).toBe(true)
  })

  it('rejects years outside range', () => {
    expect(isValidBSDate({ year: 1999, month: 1, day: 1 })).toBe(false)
    expect(isValidBSDate({ year: 2091, month: 1, day: 1 })).toBe(false)
  })

  it('rejects invalid months', () => {
    expect(isValidBSDate({ year: 2080, month: 0, day: 1 })).toBe(false)
    expect(isValidBSDate({ year: 2080, month: 13, day: 1 })).toBe(false)
  })

  it('rejects days exceeding month length', () => {
    // Baishakh 2080 has 31 days
    expect(isValidBSDate({ year: 2080, month: 1, day: 31 })).toBe(true)
    expect(isValidBSDate({ year: 2080, month: 1, day: 32 })).toBe(false)
  })
})

describe('getDaysInBSMonth', () => {
  it('returns correct day counts for known months', () => {
    // Baishakh 2080 = 31 days
    expect(getDaysInBSMonth(2080, 1)).toBe(31)
  })

  it('returns 30 for out-of-range queries', () => {
    expect(getDaysInBSMonth(9999, 1)).toBe(30)
  })
})

/**
 * Issue #349 — a full timestamp was passed through unchanged and then had
 * `T12:00:00` appended, producing `2026-09-06T13:05:05.566ZT12:00:00`.
 * `gregorianToBs` threw and the catch clamped to BS 2000/01/01, so an
 * invoice created today rendered a Bikram Sambat date 83 years out beside a
 * correct AD date. Seen in production on the invoice Activity panel and the
 * agreement status-history timeline.
 */
describe('adToBS — timestamps resolve to their calendar day (#349)', () => {
  it('converts an ISO timestamp to the same day as the date-only form', () => {
    const fromDay = adToBS('2026-09-06')
    const fromTimestamp = adToBS('2026-09-06T13:05:05.566Z')
    expect(fromTimestamp).toEqual(fromDay)
  })

  it('no longer clamps a valid timestamp to the BS floor', () => {
    const bs = adToBS('2026-09-06T13:05:05.566Z')!
    expect(bs).not.toEqual({ year: 2000, month: 1, day: 1 })
    expect(bs.year).toBeGreaterThan(2080)
  })

  it('handles a timestamp with no milliseconds and no zone', () => {
    expect(adToBS('2026-09-06T13:05:05')).toEqual(adToBS('2026-09-06'))
  })

  it('leaves date-only strings exactly as they were', () => {
    expect(adToBS('2026-03-18')).toEqual(adToBS('2026-03-18'))
    expect(adToBS('2026-03-18')!.year).toBeGreaterThan(2080)
  })

  it('still accepts a Date and agrees with its string form', () => {
    const d = new Date(2026, 8, 6, 13, 5)
    expect(adToBS(d)).toEqual(adToBS('2026-09-06'))
  })

  it('returns null for unparseable input', () => {
    expect(adToBS('not-a-date')).toBeNull()
  })
})

describe('adToBS across BS 2083/2084', () => {
  // The official BS 2083 is 365 days ([31,31,32,31,31,31,30,29,30,29,30,30],
  // shared-types 0.109+): Chaitra 30 2083 is 13 Apr 2027 and 1 Baishakh 2084
  // is 14 Apr 2027 (#752 CAL-1, CAL-7).
  it.each([
    ['2027-01-14', { year: 2083, month: 9, day: 30 }],
    ['2027-04-13', { year: 2083, month: 12, day: 30 }],
    ['2027-04-14', { year: 2084, month: 1, day: 1 }],
    ['2027-04-15', { year: 2084, month: 1, day: 2 }],
  ])('%s', (ad, bs) => {
    expect(adToBS(ad)).toEqual(bs)
  })

  it('round-trips with bsToAD', () => {
    expect(adToBS(bsToAD({ year: 2083, month: 12, day: 30 }))).toEqual({ year: 2083, month: 12, day: 30 })
  })
})

describe('official BS 2083 anchors (#752 CAL-1, CAL-7)', () => {
  it.each([
    [{ year: 2083, month: 1, day: 1 }, '2026-04-14'],
    [{ year: 2083, month: 8, day: 1 }, '2026-11-17'],
    [{ year: 2083, month: 8, day: 18 }, '2026-12-04'],
    [{ year: 2083, month: 12, day: 30 }, '2027-04-13'],
    [{ year: 2084, month: 1, day: 1 }, '2027-04-14'],
  ])('BS %o is AD %s, both ways', (bs, ad) => {
    expect(adToBS(ad)).toEqual(bs)
    const back = bsToAD(bs)
    expect(back.getFullYear()).toBe(Number(ad.slice(0, 4)))
    expect(back.getMonth() + 1).toBe(Number(ad.slice(5, 7)))
    expect(back.getDate()).toBe(Number(ad.slice(8, 10)))
  })

  it('makes BS 2083 365 days long, Mangsir and Magh 29 days', () => {
    expect(getDaysInBSMonth(2083, 8)).toBe(29)
    expect(getDaysInBSMonth(2083, 10)).toBe(29)
    const total = Array.from({ length: 12 }, (_, i) => getDaysInBSMonth(2083, i + 1)).reduce((a, b) => a + b, 0)
    expect(total).toBe(365)
  })
})

describe('a timestamp names the school day, whatever the device zone (#752 CAL-6)', () => {
  // 21:00 on Thursday 3 December in Chicago (UTC−6) is 08:45 on Friday 4 December in Kathmandu.
  const INSTANT = '2026-12-04T03:00:00Z'
  const originalTz = process.env.TZ

  afterEach(() => {
    process.env.TZ = originalTz
    resetSchoolContext()
  })

  const read = (deviceZone: string) => {
    process.env.TZ = deviceZone
    return {
      explicit: adToBS(INSTANT, 'Asia/Kathmandu'),
      workspace: (() => {
        broadcastSchoolChange('s1', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
        return adToBS(INSTANT)
      })(),
      string: toBSString(INSTANT),
    }
  }

  it('reads 18 Mangsir 2083 with the device in UTC−6 and in Asia/Kathmandu: 0-day drift', () => {
    const chicago = read('America/Chicago')
    const kathmandu = read('Asia/Kathmandu')
    expect(chicago.explicit).toEqual({ year: 2083, month: 8, day: 18 })
    expect(chicago.workspace).toEqual({ year: 2083, month: 8, day: 18 })
    expect(chicago.string).toBe('2083/08/18')
    expect(kathmandu).toEqual(chicago)
  })

  it('leaves a date-only value and a local Date on their own day', () => {
    process.env.TZ = 'America/Chicago'
    expect(adToBS('2026-12-04', 'Asia/Kathmandu')).toEqual({ year: 2083, month: 8, day: 18 })
    expect(adToBS(new Date(2026, 11, 4), 'Asia/Kathmandu')).toEqual({ year: 2083, month: 8, day: 18 })
  })
})
