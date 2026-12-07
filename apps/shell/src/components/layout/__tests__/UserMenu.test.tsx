/**
 * The avatar menu (SS1, S7-06): the role in words; You / This school /
 * Organization and "Set up in their module", filtered by ABAC; and a language choice that is applied now, kept on the device and saved to
 * the person's account.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { i18n, initI18n } from '@edforge/i18n'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS } from '@/test/personas'

const state = vi.hoisted(() => ({
  user: null as UserIdentity | null,
  activeSchoolId: null as string | null,
  signOut: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, onClick, className }: { to: string; children: ReactNode; onClick?: () => void; className?: string }) => (
    <a href={to} className={className} onClick={(e) => { e.preventDefault(); onClick?.() }}>
      {children}
    </a>
  ),
}))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user, signOut: state.signOut }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: state.activeSchoolId }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useActiveSchool: () => ({
    activeSchool: Object.values(SCHOOLS).find((s) => s.id === state.activeSchoolId) ?? null,
  }),
}))
vi.mock('../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => undefined }))

const updatePreferences = vi.hoisted(() => vi.fn())
vi.mock('../../../services/users.service', () => ({ usersService: { updatePreferences } }))
vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }))

import { UserMenu } from '../UserMenu'

function renderMenu(user: UserIdentity, activeSchoolId: string | null = SCHOOLS.scoggins.id) {
  state.user = user
  state.activeSchoolId = activeSchoolId
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <ABACContext.Provider value={{ user, activeSchoolId }}>
        <UserMenu />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: `Your account, ${user.displayName}` }))
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  vi.clearAllMocks()
  window.localStorage.clear()
  await i18n.changeLanguage('en')
  updatePreferences.mockResolvedValue({ language: 'ne' })
})

describe('UserMenu', () => {
  it('names an organization admin in words', () => {
    renderMenu(PERSONAS.orgAdmin)
    expect(screen.getByText('Organization admin')).toBeInTheDocument()
    expect(screen.queryByText('TenantAdmin')).not.toBeInTheDocument()
  })

  it('names a school role with the header’s school', () => {
    renderMenu(PERSONAS.principal)
    expect(screen.getByText('Principal · Scoggins Middle School')).toBeInTheDocument()
  })

  const group = (name: string) => screen.queryByRole('region', { name })
  const rows = (name: string) => within(group(name)!).getAllByRole('link').map((a) => a.textContent)

  it('a teacher sees You, linking into Settings, and no school, organization or setup rows', () => {
    renderMenu(PERSONAS.teacher)
    expect(rows('You')).toEqual(['Your profile', 'Preferences', 'Sign-in & security'])
    expect(screen.getByRole('link', { name: 'Your profile' })).toHaveAttribute('href', '/settings/account')
    expect(screen.getByRole('link', { name: 'Sign-in & security' })).toHaveAttribute('href', '/settings/security')
    expect(group('Organization')).toBeNull()
    expect(group('Set up in their module')).toBeNull()
  })

  it('an organization admin sees You, This school, Organization and both modules to set up', () => {
    renderMenu(PERSONAS.orgAdmin)
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(['You', 'This school', 'Organization', 'Set up in their module'])
    expect(rows('This school')).toEqual(['School profile', 'Attendance policy', 'Branding'])
    expect(rows('Organization')).toEqual(['Workspace', 'Organization', 'Users & access', 'Roles & permissions', 'Activity log'])
    const setUp = within(group('Set up in their module')!)
    expect(setUp.getByRole('link', { name: /^Academics/ })).toHaveAttribute('href', '/academics/setup/year')
    expect(setUp.getByRole('link', { name: /^Academics/ })).toHaveTextContent('School year, Periods and bells…')
    expect(setUp.getByRole('link', { name: /^Finance/ })).toHaveAttribute('href', '/finance/configuration/fee-structures')
    expect(setUp.getByRole('link', { name: /^Finance/ })).toHaveTextContent('Fee structures, Discount rules')
  })

  it('a principal sees This school and the activity log, not the organization admin pages', () => {
    renderMenu(PERSONAS.principal)
    expect(rows('This school')).toContain('School profile')
    expect(rows('Organization')).toEqual(['Activity log'])
    expect(within(group('Set up in their module')!).getByRole('link', { name: /^Academics/ })).toBeInTheDocument()
  })

  it('every row is a 44px target', () => {
    renderMenu(PERSONAS.orgAdmin)
    for (const link of screen.getAllByRole('link')) expect(link).toHaveClass('min-h-11')
  })

  it('switches to Nepali now, keeps it on the device and saves it to the account', async () => {
    renderMenu(PERSONAS.teacher)
    fireEvent.click(screen.getByRole('button', { name: 'Language: English' }))
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /नेपाली/ }))
    await waitFor(() => expect(i18n.language).toBe('ne'))
    expect(window.localStorage.getItem('edforge-language-choice')).toBe('ne')
    await waitFor(() => expect(updatePreferences).toHaveBeenCalledWith(PERSONAS.teacher.id, { language: 'ne' }))
  })

  it('the avatar is a 44px target at tablet width (L-06)', () => {
    renderMenu(PERSONAS.principal)
    expect(screen.getByRole('button', { name: `Your account, ${PERSONAS.principal.displayName}` })).toHaveClass('md:max-lg:h-11', 'md:max-lg:w-11')
  })

  it('names the three appearance buttons Light, Dark and This device (L-14)', () => {
    renderMenu(PERSONAS.teacher)
    const group = screen.getByRole('group', { name: 'Appearance' })
    expect(within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Light', 'Dark', 'This device'])
    expect(within(group).getByRole('button', { name: 'This device' })).toBeInTheDocument()
  })

  it('signs out through the unsent-roll-call guard (S1-10)', () => {
    renderMenu(PERSONAS.teacher)
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(state.signOut).toHaveBeenCalledTimes(1)
  })
})
