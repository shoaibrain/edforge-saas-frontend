import { afterEach, describe, expect, it } from 'vitest'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { shortDay } from '../model/first-days'

describe('dates inside Today', () => {
  afterEach(() => resetSchoolContext())

  it('are Gregorian for a school on that calendar', () => {
    expect(shortDay('2027-02-10')).toBe('Feb 10')
  })

  it('are Bikram Sambat for a school on that calendar', () => {
    broadcastSchoolChange('s', 'active', { ...SYSTEM_DEFAULTS, calendarSystem: 'bikram_sambat' })
    expect(shortDay('2027-02-10')).toBe('27 Magh')
  })
})
