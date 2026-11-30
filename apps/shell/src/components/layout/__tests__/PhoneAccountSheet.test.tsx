/**
 * The phone account sheet (#717 §10.3): profile, the school switcher, EN/ने
 * and dark mode on one row, the Settings rows and sign out.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { i18n, initI18n } from '@edforge/i18n'
import type { School, UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS, schoolRow } from '@/test/personas'
import { useThemeStore } from '../../../stores/theme.store'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null, activeSchoolId: null as string | null, logout: vi.fn() }))
const navigate = vi.hoisted(() => vi.fn())
const setActiveSchool = vi.hoisted(() => vi.fn())
const getSchools = vi.hoisted(() => vi.fn())
const updatePreferences = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ to, children, onClick, search: _search, ...rest }: { to: string; children: ReactNode; onClick?: () => void; search?: unknown }) => (
    <a href={to} {...rest} onClick={(e) => { e.preventDefault(); onClick?.() }}>
      {children}
    </a>
  ),
}))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user, logout: state.logout }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: state.activeSchoolId, isSchoolTransitioning: false }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useShell: () => ({ setActiveSchool }),
  useActiveSchool: () => ({ activeSchool: Object.values(SCHOOLS).find((s) => s.id === state.activeSchoolId) ?? null }),
}))
vi.mock('../../../services/tenant.service', () => ({ tenantService: { getSchools } }))
vi.mock('../../../services/users.service', () => ({ usersService: { updatePreferences } }))
vi.mock('../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => undefined }))
vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }))

import { UserMenu } from '../UserMenu'

const ALL: School[] = [schoolRow('goldenGate'), schoolRow('himalayan'), schoolRow('scoggins')]

async function openSheet(user: UserIdentity, activeSchoolId: string = SCHOOLS.scoggins.id) {
  state.user = user
  state.activeSchoolId = activeSchoolId
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <UserMenu variant="sheet" />
    </QueryClientProvider>,
  )
  const label = new RegExp(`, ${user.displayName}$`)
  const avatar = screen.getByRole('button', { name: label })
  expect(avatar).toHaveAttribute('aria-haspopup', 'dialog')
  fireEvent.click(avatar)
  const sheet = await screen.findByRole('dialog', { name: label })
  await within(sheet).findByText(SCHOOLS.scoggins.name)
  return sheet
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  vi.clearAllMocks()
  window.localStorage.clear()
  getSchools.mockResolvedValue(ALL)
  updatePreferences.mockResolvedValue({ language: 'ne' })
  useThemeStore.getState().setTheme('light')
  await i18n.changeLanguage('en')
})

describe('PhoneAccountSheet', () => {
  it('holds the profile, the school, language and dark mode, the Settings rows and sign out', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    expect(within(sheet).getByText('Teacher · Scoggins Middle School')).toBeInTheDocument()
    expect(within(sheet).getByRole('group', { name: 'Language' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Dark mode' })).toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: 'Sign-in and security' })).toHaveAttribute('href', '/settings/security')
    expect(within(sheet).getByRole('link', { name: 'All settings' })).toHaveAttribute('href', '/settings')
    expect(within(sheet).getByText(/Dark mode applies to this phone only/)).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })

  it('a teacher at one school sees the school with no Switch', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    expect(within(sheet).queryByText('Switch')).not.toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: /Scoggins Middle School/ })).not.toBeInTheDocument()
  })

  it('switches school inside the sheet and closes it', async () => {
    const sheet = await openSheet(PERSONAS.principalOfTwo)
    const school = within(sheet).getByRole('button', { name: /Scoggins Middle School.*You work at 2 schools.*Switch/ })
    fireEvent.click(school)
    expect(within(sheet).getByRole('heading', { name: 'Choose a school' })).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: /Himalayan Model School/ }))
    expect(setActiveSchool).toHaveBeenCalledWith(SCHOOLS.himalayan.id)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('an organization admin can add or manage schools from the school list', async () => {
    const sheet = await openSheet(PERSONAS.orgAdmin)
    fireEvent.click(within(sheet).getByRole('button', { name: /3 schools in your organization/ }))
    expect(within(sheet).getByRole('link', { name: 'New school' })).toHaveAttribute('href', '/settings/organization/schools/new')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Account' }))
    expect(within(sheet).getByRole('group', { name: 'Language' })).toBeInTheDocument()
  })

  it('ने switches to Nepali now and saves it to the account', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    const nepali = within(sheet).getByRole('button', { name: 'Nepali' })
    expect(nepali).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(nepali)
    await waitFor(() => expect(i18n.language).toBe('ne'))
    await waitFor(() => expect(updatePreferences).toHaveBeenCalledWith(PERSONAS.teacher.id, { language: 'ne' }))
  })

  it('the dark mode button flips light and dark, with no Auto option', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    const dark = within(sheet).getByRole('button', { name: 'Dark mode' })
    expect(dark).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(dark)
    expect(useThemeStore.getState().theme).toBe('dark')
    expect(dark).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(dark)
    expect(useThemeStore.getState().theme).toBe('light')
  })

  it('a Settings row opens its page and closes the sheet', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('link', { name: 'Sign-in and security' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/settings/security' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('signs out', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Sign out' }))
    expect(state.logout).toHaveBeenCalledTimes(1)
  })

  it('counts schools in Nepali digits', async () => {
    await i18n.changeLanguage('ne')
    const sheet = await openSheet(PERSONAS.principalOfTwo)
    expect(within(sheet).getByText('तपाईं २ विद्यालयमा काम गर्नुहुन्छ')).toBeInTheDocument()
  })
})
