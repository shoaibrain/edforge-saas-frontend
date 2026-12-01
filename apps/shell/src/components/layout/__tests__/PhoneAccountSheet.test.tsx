/**
 * The phone account sheet (#717 §10.3): profile, the school switcher, EN/ने
 * and dark mode on one row, the Settings rows and sign out. A real router on
 * the window's history, because a row's navigation and the sheet's history
 * entry are what SH-01 got wrong.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRootRoute, createRoute, createRouter, Outlet, RouterProvider, type AnyRouter } from '@tanstack/react-router'
import { i18n, initI18n } from '@edforge/i18n'
import type { School, UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS, schoolRow } from '@/test/personas'
import { useThemeStore } from '../../../stores/theme.store'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null, activeSchoolId: null as string | null, logout: vi.fn() }))
const setActiveSchool = vi.hoisted(() => vi.fn())
const getSchools = vi.hoisted(() => vi.fn())
const updatePreferences = vi.hoisted(() => vi.fn())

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

const PAGES = ['/finance/$', '/settings', '/settings/account', '/settings/security', '/settings/preferences', '/settings/organization', '/settings/organization/schools/new']
let router: AnyRouter | null = null

/** The sheet over a module page, as on a phone: the avatar in the chrome, the page under it. */
async function openSheet(user: UserIdentity, activeSchoolId: string = SCHOOLS.scoggins.id) {
  state.user = user
  state.activeSchoolId = activeSchoolId
  window.history.replaceState(null, '', '/finance/payments')
  const root = createRootRoute({
    component: () => (
      <>
        <UserMenu variant="sheet" />
        <Outlet />
      </>
    ),
  })
  const pages = PAGES.map((path) => createRoute({ getParentRoute: () => root, path, component: () => <p>Page {path}</p> }))
  router = createRouter({ routeTree: root.addChildren(pages) })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  const label = new RegExp(`, ${user.displayName}$`)
  const avatar = await screen.findByRole('button', { name: label })
  expect(avatar).toHaveAttribute('aria-haspopup', 'dialog')
  fireEvent.click(avatar)
  const sheet = await screen.findByRole('dialog', { name: label })
  await within(sheet).findByText(SCHOOLS.scoggins.name)
  return sheet
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(() => {
  cleanup()
  router?.history.destroy()
  router = null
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
    // L-20: the count alone; "in your organization" truncated on a phone and the sheet already says it.
    expect(within(sheet).getByText('3 schools')).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: /3 schools/ }))
    expect(within(sheet).getByRole('link', { name: 'New school' })).toHaveAttribute('href', '/settings/organization/schools/new')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Account' }))
    expect(within(sheet).getByRole('group', { name: 'Language' })).toBeInTheDocument()
  })

  it('Manage schools takes over the sheet’s history entry, so Back returns to the module page', async () => {
    const sheet = await openSheet(PERSONAS.orgAdmin)
    const withSheet = window.history.length
    fireEvent.click(within(sheet).getByRole('button', { name: /3 schools/ }))
    fireEvent.click(within(sheet).getByRole('link', { name: 'Manage schools' }))
    await screen.findByText('Page /settings/organization')
    expect(window.location.pathname).toBe('/settings/organization')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.history.length).toBe(withSheet)

    window.history.back()
    await screen.findByText('Page /finance/$')
    expect(window.location.pathname).toBe('/finance/payments')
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

  it('says when it follows this device, and press and hold returns there (XC-04)', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    const dark = within(sheet).getByRole('button', { name: 'Dark mode' })
    fireEvent.click(dark)
    expect(dark).toHaveAccessibleDescription(/^Dark\./)
    vi.useFakeTimers()
    try {
      fireEvent.pointerDown(dark)
      act(() => vi.advanceTimersByTime(600))
      fireEvent.pointerUp(dark)
      fireEvent.click(dark)
    } finally {
      vi.useRealTimers()
    }
    expect(useThemeStore.getState().theme).toBe('system')
    expect(dark).toHaveAccessibleDescription(/^Matches this device\./)
  })

  it.each([
    ['Profile', /Bikash/, '/settings/account'],
    ['Security', 'Sign-in and security', '/settings/security'],
    ['Preferences', 'Preferences', '/settings/preferences'],
    ['All settings', 'All settings', '/settings'],
  ] as const)('%s opens its page in place of the sheet, and Back returns to the module page (SH-01)', async (_row, name, path) => {
    const sheet = await openSheet(PERSONAS.teacher)
    const withSheet = window.history.length
    fireEvent.click(within(sheet).getByRole('link', { name }))
    await screen.findByText(`Page ${path}`)
    expect(window.location.pathname).toBe(path)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    // The destination replaced the sheet's entry: no history.back() raced the navigation.
    expect(window.history.length).toBe(withSheet)

    window.history.back()
    await screen.findByText('Page /finance/$')
    expect(window.location.pathname).toBe('/finance/payments')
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
