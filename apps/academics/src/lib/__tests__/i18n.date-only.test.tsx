import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { useAcademicsI18n } from '../i18n'

const originalTz = process.env.TZ

describe('useAcademicsI18n formatDate', () => {
  beforeEach(() => {
    process.env.TZ = 'America/Chicago'
  })

  afterEach(() => {
    process.env.TZ = originalTz
    resetSchoolContext()
  })

  it('keeps a date-only value on its day west of UTC (#371)', () => {
    const { result } = renderHook(() => useAcademicsI18n())
    expect(result.current.formatDate('2020-01-15')).toMatch(/Jan 15, 2020|15 Jan 2020/)
  })

  // 21:00 on 3 December in Chicago is 08:45 on 4 December in Kathmandu (#752 CAL-6).
  it.each(['America/Chicago', 'Asia/Kathmandu'])('names a timestamp by the school-zone day with the device in %s', (deviceZone) => {
    process.env.TZ = deviceZone
    broadcastSchoolChange('s1', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu' })
    const { result } = renderHook(() => useAcademicsI18n())
    expect(result.current.formatDate('2026-12-04T03:00:00Z')).toMatch(/Dec 4, 2026|4 Dec 2026/)
  })
})
