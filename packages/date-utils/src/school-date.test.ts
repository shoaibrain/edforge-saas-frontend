import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS, type ResolvedSettings } from '@edforge/config/resolved-settings'
import {
  schoolPartOfDay,
  addIsoDays,
  formatSchoolDate,
  formatSchoolDateRange,
  formatSchoolTime,
  isoDateInTimeZone,
  localDigits,
  schoolDateParts,
  schoolDateRangeParts,
  schoolDayOf,
  schoolToday,
} from './school-date'
import { useSchoolToday } from './hooks/useSchoolToday'

// 20:30 on Monday 23 November in Chicago is already 08:15 on Tuesday 24 November in Kathmandu.
const US_EVENING = new Date('2026-11-24T02:30:00Z')

const PABSON: ResolvedSettings = {
  ...SYSTEM_DEFAULTS,
  timezone: 'Asia/Kathmandu',
  calendarSystem: 'bikram_sambat',
  dateFormat: 'DD/MM/YYYY',
  locale: 'ne-NP',
}

const originalTz = process.env.TZ

beforeEach(() => {
  process.env.TZ = 'America/Chicago'
  resetSchoolContext()
})

afterEach(() => {
  process.env.TZ = originalTz
  resetSchoolContext()
})

describe('the school today', () => {
  it('is the school day, not the viewer day, for a US-evening viewer of a Kathmandu school', () => {
    expect(isoDateInTimeZone('Asia/Kathmandu', US_EVENING)).toBe('2026-11-24')
    expect(isoDateInTimeZone('America/Chicago', US_EVENING)).toBe('2026-11-23')
  })

  it('reads the workspace time zone when none is passed', () => {
    broadcastSchoolChange('s1', 'active', PABSON)
    expect(schoolToday(undefined, US_EVENING)).toBe('2026-11-24')
  })

  it('uses the device day, not the UTC stand-in, when the settings could not be read', () => {
    broadcastSchoolChange('s1', 'active', { ...SYSTEM_DEFAULTS, timezone: 'UTC', unread: true })
    expect(schoolToday(undefined, US_EVENING)).toBe('2026-11-23')
  })

  it('falls back to the device day without a usable zone', () => {
    expect(schoolToday(undefined, US_EVENING)).toBe('2026-11-23')
    expect(isoDateInTimeZone('Not/AZone', US_EVENING)).toBe('2026-11-23')
  })

  it('before 05:45 the UTC date is still yesterday in Nepal', () => {
    expect(isoDateInTimeZone('Asia/Kathmandu', new Date('2026-11-12T18:14:00Z'))).toBe('2026-11-12')
    expect(isoDateInTimeZone('Asia/Kathmandu', new Date('2026-11-12T18:15:00Z'))).toBe('2026-11-13')
  })

  it('uses the current time by default', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-31T20:00:00Z'))
    try {
      expect(schoolToday('Asia/Kathmandu')).toBe('2027-01-01')
    } finally {
      vi.useRealTimers()
    }
  })

  it('moves days without time-zone arithmetic', () => {
    expect(addIsoDays('2026-03-08', 1)).toBe('2026-03-09')
    expect(addIsoDays('2026-11-24', -30)).toBe('2026-10-25')
    expect(addIsoDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addIsoDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('follows a settings broadcast in the hook', () => {
    const { result } = renderHook(() => useSchoolToday())
    act(() => broadcastSchoolChange('s1', 'active', { ...PABSON, timezone: 'Pacific/Kiritimati' }))
    expect(result.current).toBe(isoDateInTimeZone('Pacific/Kiritimati'))
  })
})

describe('date-only values', () => {
  it('keep their calendar day west of UTC', () => {
    expect(schoolDayOf('2013-05-10')).toBe('2013-05-10')
    expect(formatSchoolDate('2013-05-10', 'long', { calendar: 'gregorian' })).toBe('May 10, 2013')
    expect(formatSchoolDate('2026-09-23', 'long', { calendar: 'gregorian' })).toBe('September 23, 2026')
  })

  it('a timestamp is the day it falls on in the school zone', () => {
    expect(schoolDayOf('2026-11-24T02:30:00Z', 'Asia/Kathmandu')).toBe('2026-11-24')
    expect(schoolDayOf('2026-11-24T02:30:00Z', 'America/Chicago')).toBe('2026-11-23')
  })

  it('a date sent as a UTC-midnight instant keeps its date', () => {
    expect(schoolDayOf('2013-05-10T00:00:00.000Z', 'America/Chicago')).toBe('2013-05-10')
    expect(formatSchoolDate('2026-09-23T00:00:00Z', 'long', { calendar: 'gregorian' })).toBe('September 23, 2026')
  })

  it('an empty or unreadable value is a dash', () => {
    expect(formatSchoolDate(null)).toBe('—')
    expect(formatSchoolDate('not a date')).toBe('—')
  })
})

describe('formatSchoolDate', () => {
  it('prints Bikram Sambat first with the Gregorian day after it', () => {
    const options = { calendar: 'bikram_sambat', secondary: true }
    expect(formatSchoolDate('2026-11-24', 'weekday', options)).toBe('Tuesday, 8 Mangsir 2083 · Nov 24')
    expect(formatSchoolDate('2026-11-24', 'long', options)).toBe('8 Mangsir 2083 · Nov 24, 2026')
    expect(formatSchoolDate('2026-11-24', 'numeric', { ...options, dateFormat: 'DD/MM/YYYY' })).toBe('2083/08/08 · 24/11/2026')
    expect(formatSchoolDate('2026-11-24', 'monthDay', { calendar: 'bikram_sambat' })).toBe('8 Mangsir')
  })

  it('prints a Gregorian school in its own format', () => {
    const options = { calendar: 'gregorian', dateFormat: 'MM/DD/YYYY', secondary: true }
    expect(formatSchoolDate('2026-11-24', 'weekday', options)).toBe('Tuesday, November 24, 2026')
    expect(formatSchoolDate('2026-11-24', 'medium', options)).toBe('Nov 24, 2026')
    expect(formatSchoolDate('2026-11-24', 'numeric', options)).toBe('11/24/2026')
  })

  it('takes the calendar and format from the workspace', () => {
    broadcastSchoolChange('s1', 'active', PABSON)
    expect(formatSchoolDate('2026-04-14', 'long')).toBe('1 Baishakh 2083')
    expect(formatSchoolDate('2026-11-24T02:30:00Z', 'long')).toBe('8 Mangsir 2083')
  })

  it('prints Nepali month names and digits in the Nepali UI', () => {
    expect(formatSchoolDate('2026-11-24', 'long', { calendar: 'bikram_sambat', language: 'ne' })).toBe('८ मंसिर २०८३')
  })

  it('names the calendar of a date outside the Bikram Sambat range', () => {
    expect(formatSchoolDate('1900-01-01', 'medium', { calendar: 'bikram_sambat' })).toBe('Jan 1, 1900 AD')
  })
})

describe('formatSchoolDateRange', () => {
  it('shows an academic year in Bikram Sambat with the Gregorian range second', () => {
    expect(schoolDateRangeParts('2026-04-14', '2027-04-13', 'long', { calendar: 'bikram_sambat', secondary: true })).toEqual({
      primary: '1 Baishakh 2083 – 30 Chaitra 2083',
      secondary: 'Apr 14, 2026 – Apr 13, 2027',
    })
    expect(formatSchoolDateRange('2026-04-14', '2027-04-13', 'medium', { calendar: 'gregorian' })).toBe('Apr 14, 2026 – Apr 13, 2027')
    expect(formatSchoolDateRange('2026-04-14', null)).toBe('—')
  })
})

describe('localDigits', () => {
  it('writes digits in Devanagari for Nepali and leaves English as it is', () => {
    expect(localDigits(2083, 'ne')).toBe('२०८३')
    expect(localDigits('2082-83', 'ne-NP')).toBe('२०८२-८३')
    expect(localDigits(1234, 'en')).toBe('1234')
    expect(localDigits('2083', undefined)).toBe('2083')
  })
})

describe('formatSchoolTime', () => {
  it("reads a timestamp in the school's zone, in the UI language", () => {
    broadcastSchoolChange('school-1', 'active', PABSON)
    expect(formatSchoolTime('2026-11-24T03:10:00Z')).toBe('8:55 AM')
    expect(formatSchoolTime('2026-11-24T03:10:00Z', { language: 'ne' })).toBe('बिहान ८:५५')
    expect(formatSchoolTime('2026-11-24T03:10:00Z', { timeZone: 'UTC' })).toBe('3:10 AM')
    expect(formatSchoolTime('2026-11-24T03:10:00Z', { timeZone: 'UTC', language: 'ne-NP' })).toBe('राति ३:१०')
  })

  it('leads a Nepali time with the part of the day, on a 12-hour Devanagari clock (W-7)', () => {
    const ne = (hhmm: string) => formatSchoolTime(`2026-11-24T${hhmm}:00Z`, { timeZone: 'UTC', language: 'ne' })
    expect(ne('03:59')).toBe('राति ३:५९')
    expect(ne('04:00')).toBe('बिहान ४:००')
    expect(ne('10:48')).toBe('बिहान १०:४८')
    expect(ne('11:59')).toBe('बिहान ११:५९')
    expect(ne('12:00')).toBe('दिउँसो १२:००')
    expect(ne('16:59')).toBe('दिउँसो ४:५९')
    expect(ne('17:00')).toBe('साँझ ५:००')
    expect(ne('19:59')).toBe('साँझ ७:५९')
    expect(ne('20:00')).toBe('राति ८:००')
    expect(ne('00:00')).toBe('राति १२:००')
    expect(ne('13:45')).not.toMatch(/[0-9]|पूर्वाह्न|अपराह्न/)
  })

  it('keeps English exactly as Intl writes it, every minute of the day', () => {
    for (let minute = 0; minute < 1440; minute += 1) {
      const at = new Date(Date.UTC(2026, 10, 24, 0, minute))
      for (const timeZone of ['UTC', 'Asia/Kathmandu']) {
        const intl = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).format(at)
        expect(formatSchoolTime(at, { timeZone })).toBe(intl)
        expect(formatSchoolTime(at, { timeZone, language: 'en' })).toBe(intl)
      }
    }
  })

  it("reads the Nepali day part on the school's clock, not the device's", () => {
    expect(formatSchoolTime('2026-11-24T05:03:00Z', { timeZone: 'Asia/Kathmandu', language: 'ne' })).toBe('बिहान १०:४८')
    expect(formatSchoolTime('2026-11-24T14:15:00Z', { timeZone: 'Asia/Kathmandu', language: 'ne' })).toBe('राति ८:००')
  })

  it('is empty for an unreadable value and falls back to the device zone for an unknown one', () => {
    expect(formatSchoolTime(null)).toBe('')
    expect(formatSchoolTime('not a time')).toBe('')
    expect(formatSchoolTime('2026-11-24T03:10:00Z', { timeZone: 'Nowhere/Unknown' })).toBe('9:10 PM')
    expect(formatSchoolTime('2026-11-24T03:10:00Z', { timeZone: 'Nowhere/Unknown', language: 'ne' })).toBe('राति ९:१०')
  })
})

describe('schoolPartOfDay (#752 CAL-3)', () => {
  afterEach(() => resetSchoolContext())

  it('reads the hour on the school clock, whatever the device zone', () => {
    // 03:00 UTC is 21:00 on 3 Dec in Chicago but 08:45 on 4 Dec in Kathmandu.
    const instant = new Date('2026-12-04T03:00:00Z')
    expect(schoolPartOfDay('Asia/Kathmandu', instant)).toBe('morning')
    broadcastSchoolChange('s1', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu' } as ResolvedSettings)
    expect(schoolPartOfDay(undefined, instant)).toBe('morning')
    expect(schoolPartOfDay('America/Chicago', instant)).toBe('evening')
  })

  it('uses one set of buckets: 5–12 morning, 12–17 afternoon, otherwise evening', () => {
    const at = (h: string) => schoolPartOfDay('UTC', new Date(`2026-12-04T${h}:00:00Z`))
    expect([at('04'), at('05'), at('11'), at('12'), at('16'), at('17'), at('23')]).toEqual([
      'evening', 'morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening',
    ])
  })
})

describe('Gregorian dates in Nepali, and the school’s second-date setting', () => {
  it('writes its own month names, which Chrome has none of', () => {
    expect(formatSchoolDate('2026-11-24', 'medium', { calendar: 'gregorian', language: 'ne' })).toBe('२०२६ नोभेम्बर २४')
    expect(formatSchoolDate('2026-02-04', 'monthDay', { calendar: 'gregorian', language: 'ne' })).toBe('फेब्रुअरी ४')
    expect(formatSchoolDate('2026-11-24', 'weekday', { calendar: 'gregorian', language: 'ne' })).toBe('मंगलबार, २०२६ नोभेम्बर २४')
  })

  it('leaves out the second date when the school shows one, and a preview can ask for both', () => {
    const options = { calendar: 'bikram_sambat', secondary: true }
    expect(schoolDateParts('2026-11-24', 'medium', { ...options, dualDisplay: false })?.secondary).toBeNull()
    expect(schoolDateParts('2026-11-24', 'medium', { ...options, dualDisplay: true })?.secondary).toBe('Nov 24, 2026')
  })
})
