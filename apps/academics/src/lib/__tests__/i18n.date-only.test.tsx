import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useAcademicsI18n } from '../i18n'

const originalTz = process.env.TZ

describe('useAcademicsI18n formatDate', () => {
  beforeEach(() => {
    process.env.TZ = 'America/Chicago'
  })

  afterEach(() => {
    process.env.TZ = originalTz
  })

  it('keeps a date-only value on its day west of UTC (#371)', () => {
    const { result } = renderHook(() => useAcademicsI18n())
    expect(result.current.formatDate('2020-01-15')).toMatch(/Jan 15, 2020|15 Jan 2020/)
  })
})
