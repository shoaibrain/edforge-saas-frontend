/**
 * Numbers in the UI language: Nepali gets Devanagari digits in counts and
 * i18n values while the plural form still follows the number; English is
 * left exactly as it was.
 */
import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import i18next from 'i18next'
import { localValues, useLocalNumbers } from '../useLocalNumbers'

const h = vi.hoisted(() => ({ language: 'ne' }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ i18n: { language: h.language } }) }))

describe('localValues', () => {
  it('leaves English values untouched', () => {
    const values = { count: 2, name: 'Asha' }
    expect(localValues(values, 'en')).toBe(values)
  })

  it('writes Nepali digits while the number still picks the plural form', async () => {
    const translate = await i18next.createInstance().init({
      lng: 'ne',
      resources: { ne: { translation: { students_one: '{{count}} विद्यार्थी मात्र', students_other: '{{count}} विद्यार्थी · {{amount}}' } } },
    })
    expect(translate('students', localValues({ count: 28, amount: 'रू ३४,०००' }, 'ne'))).toBe('२८ विद्यार्थी · रू ३४,०००')
    expect(translate('students', localValues({ count: 1 }, 'ne'))).toBe('१ विद्यार्थी मात्र')
  })
})

describe('useLocalNumbers', () => {
  it('formats a count in the UI language', () => {
    h.language = 'ne'
    expect(renderHook(() => useLocalNumbers()).result.current.num(118)).toBe('११८')
    h.language = 'en'
    expect(renderHook(() => useLocalNumbers()).result.current.num(118)).toBe('118')
  })
})
