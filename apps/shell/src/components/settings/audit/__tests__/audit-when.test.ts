/**
 * An audit entry's date and time: the school calendar first, the Gregorian
 * date and the time after it, all in the UI language's digits.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { auditTime, auditWhen } from '../audit-items'

const AT = '2026-11-24T03:10:00.000Z'

const school = { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' as const, enableDualDateDisplay: true }

beforeEach(() => {
  broadcastSchoolChange('school-hill', 'active', school)
})

afterEach(() => resetSchoolContext())

describe('auditWhen', () => {
  it('reads Bikram Sambat first, then the Gregorian date and the school time', () => {
    expect(auditWhen(AT, { language: 'en', timeZone: 'Asia/Kathmandu' })).toBe('8 Mangsir 2083 · Nov 24, 2026 · 8:55 AM')
  })

  it('leaves the Gregorian date out for a school that shows one calendar', () => {
    broadcastSchoolChange('school-hill', 'active', { ...school, enableDualDateDisplay: false })
    expect(auditWhen(AT, { language: 'en', timeZone: 'Asia/Kathmandu' })).toBe('8 Mangsir 2083 · 8:55 AM')
  })

  it('writes every part in Nepali digits for a Nepali language code, regional or not', () => {
    for (const language of ['ne', 'ne-NP']) {
      const when = auditWhen(AT, { language, timeZone: 'Asia/Kathmandu' })
      expect(when.startsWith('८ मंसिर २०८३ · ')).toBe(true)
      expect(when.endsWith(' · बिहान ८:५५')).toBe(true)
      expect(when).not.toMatch(/[0-9]/)
    }
  })
})

describe('auditTime', () => {
  it('is the time alone, in the school zone and the UI language, for an entry under its day heading', () => {
    expect(auditTime(AT, { language: 'en', timeZone: 'Asia/Kathmandu' })).toBe('8:55 AM')
    expect(auditTime(AT, { language: 'en', timeZone: 'America/New_York' })).toBe('10:10 PM')
    expect(auditTime(AT, { language: 'ne', timeZone: 'Asia/Kathmandu' })).not.toMatch(/[0-9]/)
  })
})
