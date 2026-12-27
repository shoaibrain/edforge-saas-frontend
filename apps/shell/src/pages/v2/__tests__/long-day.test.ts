import { afterEach, describe, expect, it } from 'vitest'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS, type ResolvedSettings } from '@edforge/config/resolved-settings'
import { longDay } from '../long-day'

const BS: ResolvedSettings = { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' }

describe('the day under a page title', () => {
  afterEach(() => resetSchoolContext())

  it('is Gregorian for a Gregorian school', () => {
    expect(longDay('2027-02-10')).toBe('Wednesday, February 10, 2027')
  })

  it('is Bikram Sambat for a school on it, with the Gregorian date beside it where the school shows both', () => {
    broadcastSchoolChange('s', 'active', { ...BS, enableDualDateDisplay: true })
    expect(longDay('2027-02-10')).toMatch(/^Wednesday, \d+ Magh 2083 · Feb 10$/)
    broadcastSchoolChange('s', 'active', { ...BS, enableDualDateDisplay: false })
    expect(longDay('2027-02-10')).toMatch(/^Wednesday, \d+ Magh 2083$/)
  })
})
