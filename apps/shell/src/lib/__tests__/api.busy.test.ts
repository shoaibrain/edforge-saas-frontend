/**
 * S1-12: when the API client gives up on a throttled request it raises
 * `edforge:api-busy`; the shell says so once, in the person's language.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const toastError = vi.fn()
vi.mock('sonner', () => ({ toast: { error: (...a: unknown[]) => toastError(...a) } }))

import { initI18n, i18n } from '@edforge/i18n'
import { API_BUSY_EVENT } from '@edforge/api-client'
import '../api'

beforeEach(async () => {
  await initI18n().changeLanguage('en')
  toastError.mockReset()
})
afterEach(async () => {
  await i18n.changeLanguage('en')
})

describe('EdForge is busy (S1-12)', () => {
  it('shows the busy message, under one id so repeats do not stack', () => {
    window.dispatchEvent(new CustomEvent(API_BUSY_EVENT))
    window.dispatchEvent(new CustomEvent(API_BUSY_EVENT))
    expect(toastError).toHaveBeenCalledWith('EdForge is busy — try again in a moment', { id: API_BUSY_EVENT })
    expect(new Set(toastError.mock.calls.map((c) => (c[1] as { id: string }).id))).toEqual(new Set([API_BUSY_EVENT]))
  })

  it('says it in Nepali', async () => {
    await i18n.changeLanguage('ne')
    window.dispatchEvent(new CustomEvent(API_BUSY_EVENT))
    expect(toastError).toHaveBeenCalledWith('EdForge व्यस्त छ — केही बेरमा फेरि प्रयास गर्नुहोस्', { id: API_BUSY_EVENT })
  })
})
