/**
 * The phone dock (#752 UI-24): an admin gets Today · Academics · People ·
 * Finance · Account, and Account opens the account sheet. Landscape keeps its
 * inline tabs and the avatar stays in its bar, so the inline variant has no
 * Account tab.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

const state = vi.hoisted(() => ({
  user: { name: 'Asha Admin', displayName: 'Asha Admin', globalRole: 'TenantAdmin', assignments: {} } as Record<string, unknown>,
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../hooks/useSecureNavItems', () => ({ useSecureNavGroups: (groups: unknown) => groups }))
vi.mock('../../../hooks/useSidebarModule', () => ({ usePathname: () => '/finance' }))
vi.mock('../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => undefined }))
vi.mock('../../../lib/app-modules', () => ({ preloadAppModule: () => undefined }))
vi.mock('../PhoneAccountSheet', () => ({
  PhoneAccountSheet: ({ open, label }: { open: boolean; label: string }) => (open ? <div role="dialog" aria-label={label} /> : null),
}))

import { TabBar } from '../TabBar'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(cleanup)

describe('Phone dock', () => {
  it('an admin gets Today, Academics, People, Finance, then Account', () => {
    render(<TabBar layout="bar" />)
    const dock = screen.getByRole('navigation')
    const names = Array.from(dock.querySelectorAll('a, button')).map((el) => el.lastElementChild?.textContent)
    expect(names).toEqual(['Today', 'Academics', 'People', 'Finance', 'Account'])
    expect(within(dock).getByRole('link', { name: 'Finance' })).toHaveAttribute('aria-current', 'page')
  })

  it('Account opens the account sheet', () => {
    render(<TabBar layout="bar" />)
    const account = screen.getByRole('button', { name: /Asha Admin/ })
    expect(account).toHaveAttribute('aria-haspopup', 'dialog')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(account)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(account).toHaveAttribute('aria-expanded', 'true')
  })

  it('the landscape inline tabs have no Account tab', () => {
    render(<TabBar layout="inline" />)
    expect(screen.queryByRole('button', { name: /Asha Admin/ })).not.toBeInTheDocument()
  })
})
