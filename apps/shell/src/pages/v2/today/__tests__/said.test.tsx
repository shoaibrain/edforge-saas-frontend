import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { initI18n, i18n } from '@edforge/i18n'
import { useSaid } from '../said'

describe('the staff Today in Nepali', () => {
  beforeAll(() => initI18n())
  afterEach(() => act(async () => void (await i18n.changeLanguage('en'))))

  it('keeps the English words for an English reader', () => {
    const { result } = renderHook(() => useSaid())
    expect(result.current.said('Take attendance')).toBe('Take attendance')
  })

  it('uses the current Today’s Nepali, and leaves a text with none as written', async () => {
    const { result } = renderHook(() => useSaid())
    await act(async () => void (await i18n.changeLanguage('ne')))
    expect(result.current.said('Take attendance')).toBe('हाजिरी लिनुहोस्')
    expect(result.current.said('Not on the clock')).toBe('Not on the clock')
  })
})
