/**
 * The sign-in footer: the three legal links and the language switch.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}))
vi.mock('@/services/users.service', () => ({ usersService: { updatePreferences: vi.fn(), getPreferences: vi.fn() } }))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: null, isAuthenticated: false }),
}))
vi.mock('@/lib/shell-context', () => ({ useShell: () => ({ workspaceSettings: null, isBootstrapping: false }) }))

import { AuthFooter } from '../AuthFooter'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(() => cleanup())

describe('AuthFooter', () => {
  it('links to the three legal pages', () => {
    render(<AuthFooter />)
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
    expect(within(footer).getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms')
    expect(within(footer).getByRole('link', { name: 'Security' })).toHaveAttribute('href', '/security')
  })

  it('carries the language switch', () => {
    render(<AuthFooter />)
    const group = within(screen.getByRole('contentinfo')).getByRole('group', { name: 'Language' })
    expect(within(group).getAllByRole('button')).toHaveLength(2)
  })

  it('offers no way to sign up or request an account', () => {
    render(<AuthFooter />)
    expect(screen.queryByRole('link', { name: /request access|sign up|create account/i })).not.toBeInTheDocument()
  })
})
