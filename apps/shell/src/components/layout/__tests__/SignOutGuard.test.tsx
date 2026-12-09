/**
 * S1-10: sign-out could not send every class's attendance, so the shell names what is
 * left and signs out only when told to. en and ne, Nepali digits under ne.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'

const state = vi.hoisted(() => ({ unsentOnSignOut: null as number | null, cancelSignOut: vi.fn(), logout: vi.fn() }))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector(state),
}))

import { SignOutGuard } from '../SignOutGuard'

beforeEach(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  state.unsentOnSignOut = null
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
})

describe('SignOutGuard', () => {
  it('shows nothing when all attendance went', () => {
    const { container } = render(<SignOutGuard />)
    expect(container).toBeEmptyDOMElement()
  })

  it('names the classes whose attendance is unsent; staying keeps the session, signing out anyway signs out', async () => {
    state.unsentOnSignOut = 2
    render(<SignOutGuard />)
    expect(await screen.findByText('Attendance for 2 classes is not sent yet. Sign out anyway?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Stay signed in' }))
    expect(state.cancelSignOut).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Sign out anyway' }))
    expect(state.logout).toHaveBeenCalledTimes(1)
  })

  it('says one class in the singular', async () => {
    state.unsentOnSignOut = 1
    render(<SignOutGuard />)
    expect(await screen.findByText('Attendance for 1 class is not sent yet. Sign out anyway?')).toBeInTheDocument()
  })

  it('asks in Nepali with Nepali digits', async () => {
    await i18n.changeLanguage('ne')
    state.unsentOnSignOut = 3
    render(<SignOutGuard />)
    expect(await screen.findByText('३ हाजिरी अझै पठाइएका छैनन्। जे भए पनि साइन आउट गर्ने?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'जे भए पनि साइन आउट गर्नुहोस्' })).toBeInTheDocument()
  })
})
