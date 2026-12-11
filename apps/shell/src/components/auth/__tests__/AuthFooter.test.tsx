/**
 * The sign-in footer: the three legal links, and nothing else.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}))

import { AuthFooter } from '../AuthFooter'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(() => cleanup())

describe('AuthFooter', () => {
  it('links to the three legal pages, and only those', () => {
    render(<AuthFooter />)
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
    expect(within(footer).getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms')
    expect(within(footer).getByRole('link', { name: 'Security' })).toHaveAttribute('href', '/security')
    expect(within(footer).getAllByRole('link')).toHaveLength(3)
  })

  it('has no language switch', () => {
    render(<AuthFooter />)
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).queryByRole('group')).not.toBeInTheDocument()
    expect(within(footer).queryByRole('group', { name: /language|भाषा/i })).not.toBeInTheDocument()
    expect(within(footer).queryByRole('button')).not.toBeInTheDocument()
    expect(within(footer).queryByText('नेपाली')).not.toBeInTheDocument()
  })

  it('offers no way to sign up or request an account', () => {
    render(<AuthFooter />)
    expect(screen.queryByRole('link', { name: /request access|sign up|create account/i })).not.toBeInTheDocument()
  })
})
