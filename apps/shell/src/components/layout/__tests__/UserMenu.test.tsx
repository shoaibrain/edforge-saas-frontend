/**
 * The avatar menu (SS1): the role in words, Your profile and All settings,
 * and a language choice that is applied now, kept on the device and saved to
 * the person's account.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { i18n, initI18n } from '@edforge/i18n'
import type { UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS } from '@/test/personas'

const state = vi.hoisted(() => ({
  user: null as UserIdentity | null,
  activeSchoolId: null as string | null,
  logout: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, onClick, className }: { to: string; children: ReactNode; onClick?: () => void; className?: string }) => (
    <a href={to} className={className} onClick={(e) => { e.preventDefault(); onClick?.() }}>
      {children}
    </a>
  ),
}))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user, logout: state.logout }),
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
      <UserMenu />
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

  it('opens Your profile at /settings/account and All settings at /settings', () => {
    renderMenu(PERSONAS.teacher)
    expect(screen.getByRole('link', { name: 'Your profile' })).toHaveAttribute('href', '/settings/account')
    expect(screen.getByRole('link', { name: 'Sign-in & security' })).toHaveAttribute('href', '/settings/security')
    expect(screen.getByRole('link', { name: 'All settings' })).toHaveAttribute('href', '/settings')
  })

  it('switches to Nepali now, keeps it on the device and saves it to the account', async () => {
    renderMenu(PERSONAS.teacher)
    fireEvent.click(screen.getByRole('button', { name: 'Language: English' }))
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: /नेपाली/ }))
    await waitFor(() => expect(i18n.language).toBe('ne'))
    expect(window.localStorage.getItem('edforge-language-choice')).toBe('ne')
    await waitFor(() => expect(updatePreferences).toHaveBeenCalledWith(PERSONAS.teacher.id, { language: 'ne' }))
  })

  it('signs out', () => {
    renderMenu(PERSONAS.teacher)
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(state.logout).toHaveBeenCalledTimes(1)
  })

  it('phones: the avatar opens the same panel as a bottom sheet, which closes when you leave', async () => {
    state.user = PERSONAS.teacher
    state.activeSchoolId = SCHOOLS.scoggins.id
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <UserMenu variant="sheet" />
      </QueryClientProvider>,
    )
    const avatar = screen.getByRole('button', { name: `Your account, ${PERSONAS.teacher.displayName}` })
    expect(avatar.getAttribute('aria-haspopup')).toBe('dialog')
    fireEvent.click(avatar)
    const sheet = await screen.findByRole('dialog', { name: `Your account, ${PERSONAS.teacher.displayName}` })
    expect(sheet.querySelector('[data-sheet]')).not.toBeNull()
    expect(within(sheet).getByText('Appearance')).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('link', { name: 'Your profile' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
