/**
 * The account on a phone (N-3, D-17): one account design in a sheet from the
 * account circle. You, the school only with more than one, Display and
 * language (the Display view, ending with Language as its own page),
 * Settings, Sign out. A real router on the window's history, because a row
 * that leaves replaces the sheet's entry (SH-01) and its page's "‹ Account"
 * goes back to the page the sheet was opened over, with the sheet showing
 * again (CA-6).
 */
import { useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRootRoute, createRoute, createRouter, Link, Outlet, RouterProvider, type AnyRouter } from '@tanstack/react-router'
import { i18n, initI18n } from '@edforge/i18n'
import { ABACContext } from '@edforge/abac'
import { useAccountBack } from '@edforge/ui'
import { clearAccountSheetRequest, keepAccountTripOn, openAccountSheet } from '@edforge/config/account-sheet'
import type { School, UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS, schoolRow } from '@/test/personas'
import { useThemeStore } from '../../../stores/theme.store'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null, activeSchoolId: null as string | null, signOut: vi.fn() }))
const setActiveSchool = vi.hoisted(() => vi.fn())
const getSchools = vi.hoisted(() => vi.fn())
const updatePreferences = vi.hoisted(() => vi.fn())
const installer = vi.hoisted(() => ({ way: null as 'prompt' | 'ios' | null, install: vi.fn(async () => 'accepted' as const) }))

vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user, signOut: state.signOut }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: state.activeSchoolId, isSchoolTransitioning: false }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useShell: () => ({ setActiveSchool }),
  useSettings: () => ({ calendarSystem: 'bikram_sambat' }),
  useActiveSchool: () => ({ activeSchool: Object.values(SCHOOLS).find((s) => s.id === state.activeSchoolId) ?? null }),
}))
vi.mock('../../../services/tenant.service', () => ({ tenantService: { getSchools } }))
vi.mock('../../../services/users.service', () => ({ usersService: { updatePreferences } }))
vi.mock('../../../hooks/useInstallPrompt', () => ({ useInstallPrompt: () => ({ way: installer.way, install: installer.install }) }))
vi.mock('../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => undefined }))
vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }))

import { AccountAvatarButton, AccountSheet } from '../AccountSheet'
import { AccountMenu } from '../AccountMenu'

const ALL: School[] = [schoolRow('goldenGate'), schoolRow('himalayan'), schoolRow('scoggins')]

const SETUP_PAGES = [
  '/settings',
  '/settings/account',
  '/settings/security',
  '/settings/preferences',
]
const PAGES = ['/finance/$', '/home', '/settings/organization', '/settings/organization/schools/new']
let router: AnyRouter | null = null

/** A setup page: its back is "‹ Account" on the sheet's trip, its own parent otherwise. */
function SetupPage({ path }: { path: string }) {
  const back = useAccountBack({ label: 'Its own parent', href: '/home' })
  return (
    <>
      <p>Page {path}</p>
      <a
        href={back.href}
        onClick={(event) => {
          event.preventDefault()
          back.onPress?.()
        }}
      >
        ‹ {back.label}
      </a>
      <Link to="/home">Today</Link>
    </>
  )
}

/** The sheet over a module page, as on a phone: the avatar in the chrome, the page under it. */
async function openSheet(user: UserIdentity, activeSchoolId: string = SCHOOLS.scoggins.id, Host: () => JSX.Element = AccountAvatarButton) {
  state.user = user
  state.activeSchoolId = activeSchoolId
  window.history.replaceState(null, '', '/finance/payments')
  const root = createRootRoute({
    component: () => (
      <>
        <Host />
        <Outlet />
      </>
    ),
  })
  const pages = PAGES.map((path) => createRoute({ getParentRoute: () => root, path, component: () => <p>Page {path}</p> }))
  const setup = SETUP_PAGES.map((path) => createRoute({ getParentRoute: () => root, path, component: () => <SetupPage path={path} /> }))
  router = createRouter({ routeTree: root.addChildren([...pages, ...setup]) })
  // As the shell's router does: leaving a setup page ends its trip.
  router.subscribe('onResolved', ({ toLocation }) => keepAccountTripOn(toLocation.pathname))
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <ABACContext.Provider value={{ user, activeSchoolId }}>
        <RouterProvider router={router} />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
  const label = new RegExp(`, ${user.displayName}$`)
  const avatar = await screen.findByRole('button', { name: label })
  expect(avatar).toHaveAttribute('aria-haspopup', 'dialog')
  fireEvent.click(avatar)
  const sheet = await screen.findByRole('dialog', { name: label })
  await within(sheet).findByText(user.displayName ?? '')
  return sheet
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(() => {
  cleanup()
  router?.history.destroy()
  router = null
  clearAccountSheetRequest()
  vi.unstubAllEnvs()
})

beforeEach(async () => {
  vi.clearAllMocks()
  window.localStorage.clear()
  window.sessionStorage.clear()
  delete (globalThis as Record<string, unknown>).__edforgeAccountSheet
  getSchools.mockResolvedValue(ALL)
  updatePreferences.mockResolvedValue({ language: 'ne' })
  installer.way = null
  useThemeStore.getState().setTheme('light')
  await i18n.changeLanguage('en')
})

describe('AccountSheet: the rows', () => {
  it('you, Display and language, Settings and Sign out; no school row at one school', async () => {
    const sheet = await openSheet(PERSONAS.principal)
    expect(within(sheet).getByRole('heading', { level: 2, name: 'Your account' })).toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: /Prem|Principal/ })).toHaveAttribute('href', '/settings/account')
    expect(within(sheet).getByRole('button', { name: /^Display and language/ })).toHaveTextContent('Light')
    expect(within(sheet).queryByRole('button', { name: /^Language/ })).not.toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
    expect(within(sheet).getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: /^School/ })).not.toBeInTheDocument()
  })

  it('with several schools the School row opens the list, switches and closes', async () => {
    const sheet = await openSheet(PERSONAS.principalOfTwo)
    fireEvent.click(await within(sheet).findByRole('button', { name: /^School/ }))
    fireEvent.click(await within(sheet).findByRole('button', { name: /Himalayan Model School/ }))
    expect(setActiveSchool).toHaveBeenCalledWith(SCHOOLS.himalayan.id)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('keeps Add to Home Screen where it can be added: Safari’s three steps, or the browser’s own dialog', async () => {
    installer.way = 'ios'
    let sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Add to Home Screen' }))
    for (const step of ['Tap Share', 'Choose Add to Home Screen', 'Tap Add']) expect(await within(sheet).findByText(step)).toBeInTheDocument()
    cleanup()
    router?.history.destroy()
    installer.way = 'prompt'
    sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Add to Home Screen' }))
    expect(installer.install).toHaveBeenCalledTimes(1)
  })

  it('reads in Nepali', async () => {
    await i18n.changeLanguage('ne')
    const sheet = await openSheet(PERSONAS.teacher)
    expect(within(sheet).getByRole('heading', { level: 2, name: 'तपाईंको खाता' })).toBeInTheDocument()
  })
})

/** The iPad's dock: centred by a transform, which would trap a fixed scrim inside its own box. */
function IpadDock() {
  const [open, setOpen] = useState(false)
  return (
    <div data-testid="dock" style={{ transform: 'translateX(-50%)' }}>
      <button type="button" aria-haspopup="dialog" aria-label="Your account, Prem" onClick={() => setOpen(true)} />
      <AccountSheet open={open} onClose={() => setOpen(false)} placement="ipad" label="Your account, Prem" />
    </div>
  )
}

describe('AccountSheet: the iPad panel', () => {
  it('draws its panel and scrim on the body, outside the dock, so the whole page dims', async () => {
    const panel = await openSheet({ ...PERSONAS.principal, displayName: 'Prem' }, SCHOOLS.scoggins.id, IpadDock)
    const dock = screen.getByTestId('dock')
    const scrim = document.querySelector('[data-account-scrim]')!
    expect(scrim.parentElement).toBe(document.body)
    expect(dock.contains(panel)).toBe(false)
    expect(dock.contains(scrim)).toBe(false)
  })
})

function SidebarAccount() {
  return <AccountMenu label="Your account, Prem">Prem</AccountMenu>
}

describe('AccountMenu: the desktop menu', () => {
  it('opening it moves focus into the menu, so the keyboard carries on there', async () => {
    const menu = await openSheet({ ...PERSONAS.principal, displayName: 'Prem' }, SCHOOLS.scoggins.id, SidebarAccount)
    await waitFor(() => expect(menu.contains(document.activeElement)).toBe(true))
  })
})

describe('AccountSheet: Display (A-15)', () => {
  afterEach(() => {
    cleanup()
    useThemeStore.getState().setContrast('standard')
    useThemeStore.getState().setGlass('clear')
  })

  it('opens the Display view: Appearance, Contrast and Glass, each one tap, saved on this device', async () => {
    useThemeStore.getState().setContrast('system')
    const sheet = await openSheet(PERSONAS.teacher)
    const row = within(sheet).getByRole('button', { name: /^Display/ })
    expect(row).toHaveTextContent('Light')
    fireEvent.click(row)
    expect(within(sheet).getByRole('heading', { level: 2, name: 'Display' })).toBeInTheDocument()
    const appearance = within(sheet).getByRole('radiogroup', { name: 'Appearance' })
    expect(within(appearance).getAllByRole('radio').map((o) => o.textContent)).toEqual(['Automatic', 'Light', 'Dark'])
    expect(within(appearance).getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true')
    const contrast = within(sheet).getByRole('radiogroup', { name: 'Contrast' })
    expect(within(contrast).getByRole('radio', { name: 'Automatic' })).toHaveAttribute('aria-checked', 'true')
    const glass = within(sheet).getByRole('radiogroup', { name: 'Glass' })
    expect(within(glass).getAllByRole('radio').map((o) => o.textContent)).toEqual(['Clear', 'Tinted', 'Solid'])
    expect(within(sheet).getByText('How much of the page shows through the dock and the bars.')).toBeInTheDocument()
    expect(within(sheet).getByText('Saved on this device.')).toBeInTheDocument()

    fireEvent.click(within(appearance).getByRole('radio', { name: 'Dark' }))
    expect(useThemeStore.getState().theme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    fireEvent.click(within(glass).getByRole('radio', { name: 'Tinted' }))
    expect(document.documentElement).toHaveClass('ef-glass-tinted')
    expect(within(glass).getByRole('radio', { name: 'Tinted' })).toHaveAttribute('aria-checked', 'true')
    expect(JSON.parse(localStorage.getItem('edforge-theme')!).state).toMatchObject({ theme: 'dark', glass: 'tinted' })
  })

  it('more contrast keeps the glass solid and says so', async () => {
    useThemeStore.getState().setGlass('tinted')
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('button', { name: /^Display/ }))
    fireEvent.click(within(within(sheet).getByRole('radiogroup', { name: 'Contrast' })).getByRole('radio', { name: 'More' }))
    const glass = within(sheet).getByRole('radiogroup', { name: 'Glass' })
    expect(within(glass).getByRole('radio', { name: 'Solid' })).toHaveAttribute('aria-checked', 'true')
    expect(within(glass).getByRole('radio', { name: 'Clear' })).toHaveAttribute('aria-disabled', 'true')
    expect(within(glass).getByRole('radio', { name: 'Tinted' })).toHaveAttribute('aria-checked', 'false')
    expect(within(sheet).getByText('More contrast keeps bars and the dock solid.')).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Back to your account' }))
    expect(within(sheet).getByRole('button', { name: /^Display/ })).toHaveTextContent('Light, more contrast')
  })
})

describe('AccountSheet: the language page (LG-1)', () => {
  it('pushes a page of languages by their own names, and choosing one saves it to the account', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('button', { name: /^Display/ }))
    expect(within(sheet).getByRole('button', { name: /^Language/ })).toHaveTextContent('English')
    fireEvent.click(within(sheet).getByRole('button', { name: /^Language/ }))
    expect(within(sheet).getByRole('heading', { level: 2, name: 'Language' })).toBeInTheDocument()
    expect(within(sheet).getByRole('searchbox', { name: 'Search languages' })).toBeInTheDocument()
    expect(within(sheet).getByRole('menuitemradio', { name: /English/ })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(sheet).getByRole('menuitemradio', { name: /नेपाली/ }))
    await waitFor(() => expect(i18n.language).toBe('ne'))
    await waitFor(() => expect(updatePreferences).toHaveBeenCalledWith(PERSONAS.teacher.id, { language: 'ne' }))
  })

  it('search narrows the list and says when nothing matches; back returns to Display, then the account', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('button', { name: /^Display/ }))
    expect(within(sheet).getByRole('button', { name: /^Language/ })).toHaveTextContent('English')
    fireEvent.click(within(sheet).getByRole('button', { name: /^Language/ }))
    const search = within(sheet).getByRole('searchbox', { name: 'Search languages' })
    fireEvent.change(search, { target: { value: 'nep' } })
    expect(within(sheet).getAllByRole('menuitemradio')).toHaveLength(1)
    fireEvent.change(search, { target: { value: 'zzz' } })
    expect(within(sheet).getByText('No language matches “zzz”.')).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Back to Display' }))
    expect(within(sheet).getByRole('heading', { level: 2, name: 'Display' })).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Back to your account' }))
    expect(within(sheet).getByRole('heading', { level: 2, name: 'Your account' })).toBeInTheDocument()
  })
})

describe('AccountSheet: a row that leaves and "‹ Account" (SH-01, CA-6)', () => {
  it.each([
    [/Bikash/, '/settings/account'],
    ['Settings', '/settings'],
  ] as const)('%s opens its page in place of the sheet; "‹ Account" returns to the opener with the sheet', async (name, path) => {
    const sheet = await openSheet(PERSONAS.teacher)
    const withSheet = window.history.length
    fireEvent.click(within(sheet).getByRole('link', { name }))
    await screen.findByText(`Page ${path}`)
    expect(window.location.pathname).toBe(path)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.history.length).toBe(withSheet)
    const back = screen.getByRole('link', { name: '‹ Account' })
    expect(back).toHaveAttribute('href', '/finance/payments')
    fireEvent.click(back)
    await screen.findByText('Page /finance/$')
    expect(await screen.findByRole('dialog', { name: /Bikash/ })).toBeInTheDocument()
  })

  it('Back from the page returns to the opener without the sheet', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('link', { name: 'Settings' }))
    await screen.findByText('Page /settings')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    act(() => window.history.back())
    await screen.findByText('Page /finance/$')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens for anyone who asks through the channel, and Close closes it', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    act(() => openAccountSheet())
    expect(await screen.findByRole('dialog', { name: /Bikash/ })).toBeInTheDocument()
  })

  it('signs out through the unsent-roll-call guard (S1-10)', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Sign out' }))
    expect(state.signOut).toHaveBeenCalledTimes(1)
  })
})
