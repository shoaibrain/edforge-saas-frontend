/**
 * The signed-out English / नेपाली switch: two real buttons in a labelled
 * group, each in its own language, that switch the page and keep the choice
 * on this device without ever saving to an account.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { i18n, initI18n } from '@edforge/i18n'

const updatePreferences = vi.hoisted(() => vi.fn())
vi.mock('@/services/users.service', () => ({ usersService: { updatePreferences, getPreferences: vi.fn() } }))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: null, isAuthenticated: false }),
}))
vi.mock('@/lib/shell-context', () => ({ useShell: () => ({ workspaceSettings: null, isBootstrapping: false }) }))

import { LanguageSwitch } from '../LanguageSwitch'
import { DEVICE_CHOICE_KEY, DEVICE_LANGUAGE_KEY, deviceLanguage } from '@/lib/settings/language'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  vi.clearAllMocks()
  window.localStorage.clear()
  await i18n.changeLanguage('en')
})

afterEach(() => cleanup())

describe('LanguageSwitch', () => {
  it('is a labelled group of two buttons, each in its own language', () => {
    render(<LanguageSwitch />)
    expect(screen.getByRole('group', { name: 'Language' })).toBeInTheDocument()
    const english = screen.getByRole('button', { name: 'English' })
    const nepali = screen.getByRole('button', { name: 'नेपाली' })
    expect(english).toHaveAttribute('lang', 'en')
    expect(nepali).toHaveAttribute('lang', 'ne')
    expect(english).toHaveAttribute('aria-pressed', 'true')
    expect(nepali).toHaveAttribute('aria-pressed', 'false')
  })

  it('switches to Nepali, keeps it on this device, and labels the group in Nepali', async () => {
    const user = userEvent.setup()
    render(<LanguageSwitch />)
    await user.click(screen.getByRole('button', { name: 'नेपाली' }))
    await waitFor(() => expect(i18n.language).toBe('ne'))
    expect(screen.getByRole('button', { name: 'नेपाली' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('group', { name: 'भाषा' })).toBeInTheDocument()
    expect(window.localStorage.getItem(DEVICE_CHOICE_KEY)).toBe('ne')
    expect(window.localStorage.getItem(DEVICE_LANGUAGE_KEY)).toBe('ne')
    expect(deviceLanguage()).toBe('ne')
  })

  it('switches back to English', async () => {
    await i18n.changeLanguage('ne')
    const user = userEvent.setup()
    render(<LanguageSwitch />)
    await user.click(screen.getByRole('button', { name: 'English' }))
    await waitFor(() => expect(i18n.language).toBe('en'))
    expect(window.localStorage.getItem(DEVICE_CHOICE_KEY)).toBe('en')
  })

  it('never saves to an account when nobody is signed in', async () => {
    const user = userEvent.setup()
    render(<LanguageSwitch />)
    await user.click(screen.getByRole('button', { name: 'नेपाली' }))
    await user.click(screen.getByRole('button', { name: 'English' }))
    await waitFor(() => expect(i18n.language).toBe('en'))
    expect(updatePreferences).not.toHaveBeenCalled()
  })
})
