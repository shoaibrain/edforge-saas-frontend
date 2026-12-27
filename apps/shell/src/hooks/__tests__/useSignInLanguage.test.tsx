/**
 * The sign-in language, end to end through the hook: the server's pre-filled
 * en-US never switches a Nepali device back to English; a saved choice wins.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n, initI18n } from '@edforge/i18n'

const getPreferences = vi.hoisted(() => vi.fn())
vi.mock('@/services/users.service', () => ({ usersService: { getPreferences } }))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: { id: 'user-sita' } }),
}))
const shell = vi.hoisted(() => ({ workspaceSettings: { defaultLocale: 'en-US' } as { defaultLocale: string } | null, isBootstrapping: false }))
vi.mock('@/lib/shell-context', () => ({ useShell: () => shell }))

import { useSignInLanguage } from '../useLanguagePreference'
import { captureDeviceLanguage, DEVICE_LANGUAGE_KEY } from '@/lib/settings/language'

function Probe() {
  useSignInLanguage()
  return null
}

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <Probe />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  shell.workspaceSettings = { defaultLocale: 'en-US' }
})

describe('useSignInLanguage', () => {
  it('keeps a Nepali device in Nepali when the server still says en-US', async () => {
    window.localStorage.setItem(DEVICE_LANGUAGE_KEY, 'ne')
    captureDeviceLanguage()
    await i18n.changeLanguage('ne')
    getPreferences.mockResolvedValue({ language: 'en-US' })
    const change = vi.spyOn(i18n, 'changeLanguage')
    mount()
    await waitFor(() => expect(getPreferences).toHaveBeenCalled())
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(change).not.toHaveBeenCalledWith('en')
    expect(i18n.language).toBe('ne')
    change.mockRestore()
  })

  it('applies a saved Nepali choice on a new English device, and keeps it on the device', async () => {
    captureDeviceLanguage()
    await i18n.changeLanguage('en')
    getPreferences.mockResolvedValue({ language: 'ne' })
    mount()
    await waitFor(() => expect(i18n.language).toBe('ne'))
    expect(window.localStorage.getItem(DEVICE_LANGUAGE_KEY)).toBe('ne')
  })

  it('uses the workspace language on a device with no choice', async () => {
    captureDeviceLanguage()
    await i18n.changeLanguage('en')
    shell.workspaceSettings = { defaultLocale: 'ne-NP' }
    getPreferences.mockResolvedValue({ language: 'en-US' })
    mount()
    await waitFor(() => expect(i18n.language).toBe('ne'))
  })
})
