import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { formatDate } from '../utils'

const originalTz = process.env.TZ

describe('formatDate', () => {
  beforeEach(() => {
    process.env.TZ = 'America/Chicago'
  })

  afterEach(() => {
    process.env.TZ = originalTz
    resetSchoolContext()
  })

  it('keeps a birthday or hire date on its day west of UTC', () => {
    expect(formatDate('1990-05-10')).toBe('May 10, 1990')
    expect(formatDate('2024-01-15T00:00:00.000Z')).toBe('Jan 15, 2024')
    expect(formatDate(undefined)).toBe('—')
  })

  it('writes a staff date in Bikram Sambat first, with the Gregorian date after it, on a Bikram Sambat school', () => {
    broadcastSchoolChange('school-1', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true })
    expect(formatDate('2024-08-01')).toBe('17 Shrawan 2081 · Aug 1, 2024')
  })
})
