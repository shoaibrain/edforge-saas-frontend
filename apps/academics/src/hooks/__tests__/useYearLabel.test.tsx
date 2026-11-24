/**
 * Year captions and pickers show the year in the UI language's digits: the
 * generated "2083-academic-year" reads "२०८३" in Nepali and "2083" in English.
 * Download file names keep ASCII digits in every language.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'

const ui = vi.hoisted(() => ({ language: 'ne' }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: ui.language } }) }))

import { useYearFileLabel, useYearLabel } from '../useYearLabel'

const YEAR = { name: '2083-academic-year', startDate: '2026-04-14', endDate: '2027-04-13' }

afterEach(() => resetSchoolContext())

describe('useYearLabel', () => {
  it.each([
    ['ne', '२०८३'],
    ['en', '2083'],
  ])('names a Bikram Sambat year in %s digits', (language, label) => {
    ui.language = language
    broadcastSchoolChange('school-1', 'active', { ...SYSTEM_DEFAULTS, calendarSystem: 'bikram_sambat' })
    const { result } = renderHook(() => useYearLabel())
    expect(result.current(YEAR)).toBe(label)
  })

  it('keeps ASCII digits for file names, in Nepali too', () => {
    ui.language = 'ne'
    broadcastSchoolChange('school-1', 'active', { ...SYSTEM_DEFAULTS, calendarSystem: 'bikram_sambat' })
    const { result } = renderHook(() => useYearFileLabel())
    expect(result.current(YEAR)).toBe('2083')
  })
})
