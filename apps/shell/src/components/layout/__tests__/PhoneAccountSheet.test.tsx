/**
 * The phone account sheet (#760, phone spec §6.6, board A4): "Your account",
 * the school with Switch only for more than one school, setup grouped by
 * module and filtered by ABAC per role, appearance and language, sign out.
 * A real router on the window's history, because a setup row replaces the
 * sheet's entry (SH-01) and its page's "‹ Account" goes back to the page
 * the sheet was opened over, with the sheet showing again (CA-6).
 */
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
import { currentAcademicYearKey } from '../../../services/home.service'
import { listenForInstallPrompt, resetInstallPrompt } from '../../../hooks/useInstallPrompt'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null, activeSchoolId: null as string | null, signOut: vi.fn() }))
const setActiveSchool = vi.hoisted(() => vi.fn())
const getSchools = vi.hoisted(() => vi.fn())
const updatePreferences = vi.hoisted(() => vi.fn())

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
vi.mock('../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => undefined }))
vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }))

import { UserMenu } from '../UserMenu'

const ALL: School[] = [schoolRow('goldenGate'), schoolRow('himalayan'), schoolRow('scoggins')]

const ACCOUNTANT: UserIdentity = {
  ...PERSONAS.teacher,
  id: 'user-anita',
  name: 'Anita Shah',
  displayName: 'Anita',
  assignments: { [SCHOOLS.scoggins.id]: 'Accountant' },
  schoolRoles: { [SCHOOLS.scoggins.id]: ['Accountant'] },
}

const SETUP_PAGES = [
  '/academics/setup',
  '/finance/configuration/fee-structures',
  '/finance/configuration/discount-rules',
  '/settings/organization/access',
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
  const setup = SETUP_PAGES.map((path) => createRoute({ getParentRoute: () => root, path, component: () => <SetupPage path={path} /> }))
  router = createRouter({ routeTree: root.addChildren([...pages, ...setup]) })
  // As the shell's router does: leaving a setup page ends its trip.
  router.subscribe('onResolved', ({ toLocation }) => keepAccountTripOn(toLocation.pathname))
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  qc.setQueryData(currentAcademicYearKey(activeSchoolId), { yearId: 'y-2083', name: '2083' })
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
  await within(sheet).findByText(SCHOOLS.scoggins.name)
  return sheet
}

/** Each setup group's header and its rows, in order. */
function groupsOf(sheet: HTMLElement): [string, string[]][] {
  return within(sheet)
    .queryAllByRole('heading', { level: 3 })
    .map((heading) => {
      const section = heading.closest('section') as HTMLElement
      return [heading.textContent ?? '', within(section).getAllByRole('link').map((row) => row.getAttribute('href') ?? '')]
    })
}

const SCHOOL_SETUP = ['/academics/setup']
const FINANCE_SETUP = ['/finance/agreements', '/finance/configuration/fee-structures', '/finance/configuration/discount-rules']
const PEOPLE_SETUP = ['/settings/organization/access']
const YOU = ['/settings/account', '/settings/security', '/settings/preferences']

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
  useThemeStore.getState().setTheme('light')
  useThemeStore.getState().setContrast('standard')
  await i18n.changeLanguage('en')
})

describe('PhoneAccountSheet: who sees which setup (ABAC per role)', () => {
  it('an organization admin: Your account, the school with Switch, School, Finance and People setup (A4)', async () => {
    const sheet = await openSheet(PERSONAS.orgAdmin)
    expect(within(sheet).getByRole('heading', { level: 2, name: 'Your account' })).toBeInTheDocument()
    expect(within(sheet).getByText('Organization admin')).toBeInTheDocument()
    expect(within(sheet).getByText('AK')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Done' })).toBeInTheDocument()
    expect(within(sheet).getByText('3 schools in your organization')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Switch school' })).toHaveTextContent('Switch')
    expect(groupsOf(sheet)).toEqual([
      ['School setup', SCHOOL_SETUP],
      ['Finance', FINANCE_SETUP],
      ['Organization', PEOPLE_SETUP],
    ])
    expect(within(sheet).getByRole('link', { name: /^School setup\s*2083$/ })).toHaveAttribute('href', '/academics/setup')
    expect(within(sheet).getByRole('link', { name: 'All settings' })).toHaveAttribute('href', '/settings')
    expect(within(sheet).getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })

  it('a principal: School and Finance setup; People setup stays with organization admins', async () => {
    const sheet = await openSheet(PERSONAS.principal)
    expect(within(sheet).getByText('Principal')).toBeInTheDocument()
    expect(groupsOf(sheet)).toEqual([
      ['School setup', SCHOOL_SETUP],
      ['Finance', FINANCE_SETUP],
    ])
    expect(within(sheet).getByRole('link', { name: 'All settings' })).toBeInTheDocument()
  })

  it('a teacher: You alone, and no way into setup', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    expect(within(sheet).getByText('Teacher')).toBeInTheDocument()
    expect(groupsOf(sheet)).toEqual([['You', YOU]])
    expect(within(sheet).getByRole('link', { name: 'Profile' })).toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: 'Sign-in and security' })).toBeInTheDocument()
    expect(within(sheet).queryByRole('link', { name: 'All settings' })).not.toBeInTheDocument()
  })

  it('an accountant: Finance (Agreements and setup), then You', async () => {
    const sheet = await openSheet(ACCOUNTANT)
    expect(within(sheet).getByText('Accountant')).toBeInTheDocument()
    expect(groupsOf(sheet)).toEqual([
      ['Finance', FINANCE_SETUP],
      ['You', YOU],
    ])
    expect(within(sheet).queryByRole('link', { name: 'All settings' })).not.toBeInTheDocument()
  })

  it('names the You row after what the preferences page holds', async () => {
    let sheet = await openSheet(PERSONAS.teacher)
    expect(within(sheet).getByRole('link', { name: 'Preferences' })).toHaveAttribute('href', '/settings/preferences')
    cleanup()
    router?.history.destroy()
    vi.stubEnv('PUBLIC_SETTINGS_NOTIFICATIONS', 'true')
    sheet = await openSheet(PERSONAS.teacher)
    expect(within(sheet).getByRole('link', { name: 'Notifications' })).toHaveAttribute('href', '/settings/preferences')
  })
})

describe('PhoneAccountSheet: the school row', () => {
  it('hides Switch in an organization with one school', async () => {
    getSchools.mockResolvedValue([schoolRow('scoggins')])
    const sheet = await openSheet(PERSONAS.orgAdmin)
    expect(within(sheet).getByText('1 school in your organization')).toBeInTheDocument()
    expect(within(sheet).queryByText('Switch')).not.toBeInTheDocument()
  })

  it('a person at one school sees "Your school" and no Switch', async () => {
    const sheet = await openSheet(PERSONAS.principal)
    expect(within(sheet).getByText('Your school')).toBeInTheDocument()
    expect(within(sheet).queryByText('Switch')).not.toBeInTheDocument()
  })

  it('switches school inside the sheet and closes it', async () => {
    const sheet = await openSheet(PERSONAS.principalOfTwo)
    expect(within(sheet).getByText('You work at 2 schools')).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Switch school' }))
    expect(within(sheet).getByRole('heading', { name: 'Choose a school' })).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: /Himalayan Model School/ }))
    expect(setActiveSchool).toHaveBeenCalledWith(SCHOOLS.himalayan.id)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('an organization admin can add a school from the school list, and come back', async () => {
    const sheet = await openSheet(PERSONAS.orgAdmin)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Switch school' }))
    expect(within(sheet).getByRole('link', { name: 'New school' })).toHaveAttribute('href', '/settings/organization/schools/new')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Account' }))
    expect(within(sheet).getByRole('heading', { level: 2, name: 'Your account' })).toBeInTheDocument()
  })

  it('counts schools in Nepali digits', async () => {
    await i18n.changeLanguage('ne')
    const sheet = await openSheet(PERSONAS.principalOfTwo)
    expect(within(sheet).getByText('तपाईं २ विद्यालयमा काम गर्नुहुन्छ')).toBeInTheDocument()
  })
})

describe('PhoneAccountSheet: a setup row and "‹ Account" (SH-01, CA-6)', () => {
  it.each([
    [/^School setup\s*2083$/, '/academics/setup'],
    ['Fee structures', '/finance/configuration/fee-structures'],
    ['People & access', '/settings/organization/access'],
    ['All settings', '/settings'],
  ] as const)('%s opens its page in place of the sheet; "‹ Account" returns to the opener with the sheet', async (name, path) => {
    const sheet = await openSheet(PERSONAS.orgAdmin)
    const withSheet = window.history.length
    fireEvent.click(within(sheet).getByRole('link', { name }))
    await screen.findByText(`Page ${path}`)
    expect(window.location.pathname).toBe(path)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    // The destination replaced the sheet's entry: no history.back() raced the navigation.
    expect(window.history.length).toBe(withSheet)

    const back = screen.getByRole('link', { name: '‹ Account' })
    expect(back).toHaveAttribute('href', '/finance/payments')
    fireEvent.click(back)
    await screen.findByText('Page /finance/$')
    expect(window.location.pathname).toBe('/finance/payments')
    expect(await screen.findByRole('dialog', { name: /Asha/ })).toBeInTheDocument()
  })

  it('Back from the setup page returns to the opener too, without the sheet', async () => {
    const sheet = await openSheet(PERSONAS.orgAdmin)
    fireEvent.click(within(sheet).getByRole('link', { name: 'People & access' }))
    await screen.findByText('Page /settings/organization/access')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    act(() => window.history.back())
    await screen.findByText('Page /finance/$')
    expect(window.location.pathname).toBe('/finance/payments')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('reached another way, a setup page keeps its own back', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('link', { name: 'Profile' }))
    await screen.findByText('Page /settings/account')
    // Leave the page through the app, then come back to it from elsewhere.
    fireEvent.click(screen.getByRole('link', { name: 'Today' }))
    await screen.findByText('Page /home')
    await act(() => router!.navigate({ to: '/settings/account' }))
    await screen.findByText('Page /settings/account')
    expect(screen.getByRole('link', { name: '‹ Its own parent' })).toHaveAttribute('href', '/home')
  })

  it('opens for anyone who asks through the channel, and Done closes it', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    act(() => openAccountSheet())
    expect(await screen.findByRole('dialog', { name: /Bikash/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('PhoneAccountSheet: appearance, language, sign out', () => {
  it('Appearance steps through Light, Dark and Automatic', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    const appearance = within(sheet).getByRole('button', { name: /^Appearance/ })
    expect(appearance).toHaveTextContent('Light')
    fireEvent.click(appearance)
    expect(useThemeStore.getState().theme).toBe('dark')
    expect(appearance).toHaveTextContent('Dark')
    fireEvent.click(appearance)
    expect(useThemeStore.getState().theme).toBe('system')
    expect(appearance).toHaveTextContent('Automatic')
    fireEvent.click(appearance)
    expect(useThemeStore.getState().theme).toBe('light')
  })

  it('Contrast sits under Appearance and steps through Standard, More and Automatic, saved on this device (FS-4)', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    const contrast = within(sheet).getByRole('button', { name: /^Contrast/ })
    const appearance = within(sheet).getByRole('button', { name: /^Appearance/ })
    expect(appearance.compareDocumentPosition(contrast) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(contrast).toHaveTextContent('Standard')
    fireEvent.click(contrast)
    expect(useThemeStore.getState().contrast).toBe('more')
    expect(document.documentElement.dataset.theme).toBe('light-more-contrast')
    expect(contrast).toHaveTextContent('More')
    fireEvent.click(contrast)
    expect(useThemeStore.getState().contrast).toBe('system')
    expect(contrast).toHaveTextContent('Automatic')
    fireEvent.click(contrast)
    expect(useThemeStore.getState().contrast).toBe('standard')
    expect(within(sheet).getByText('Appearance and contrast are saved on this device.')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('edforge-theme')!).state).toEqual({ theme: 'light', contrast: 'standard' })
  })

  it('ने switches to Nepali now and saves it to the account', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    const language = within(sheet).getByRole('group', { name: 'Language' })
    expect(within(language).getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
    const nepali = within(language).getByRole('button', { name: 'Nepali' })
    expect(nepali).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(nepali)
    await waitFor(() => expect(i18n.language).toBe('ne'))
    await waitFor(() => expect(updatePreferences).toHaveBeenCalledWith(PERSONAS.teacher.id, { language: 'ne' }))
  })

  it('each language segment is a 44 x 44 tap target on a phone held upright, around a compact pill', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    const language = within(sheet).getByRole('group', { name: 'Language' })
    for (const name of ['English', 'Nepali']) {
      const segment = within(language).getByRole('button', { name })
      // The target: at least 44 high and 44 wide, its extra height taken back so the row keeps its size.
      expect(segment).toHaveClass('phone-portrait:min-h-11', 'phone-portrait:min-w-11', 'phone-portrait:-my-2.25')
      // The visible pill sits inside it, keeping the board's compact size.
      const pill = segment.firstElementChild as HTMLElement
      expect(pill).toHaveClass('rounded-[7px]', 'px-2.5', 'py-1.25')
      expect(segment).not.toHaveClass('px-2.5', 'py-1.25')
    }
  })

  it('signs out through the unsent-roll-call guard (S1-10)', async () => {
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Sign out' }))
    expect(state.signOut).toHaveBeenCalledTimes(1)
  })

  it('reads in Nepali', async () => {
    await i18n.changeLanguage('ne')
    const sheet = await openSheet(PERSONAS.orgAdmin)
    expect(within(sheet).getByRole('heading', { level: 2, name: 'तपाईंको खाता' })).toBeInTheDocument()
    expect(within(sheet).getByText('तपाईंको संस्थामा ३ विद्यालय')).toBeInTheDocument()
    expect(groupsOf(sheet).map(([header]) => header)).toEqual(['विद्यालय सेटअप', 'वित्त', 'संस्था'])
  })
})

describe('PhoneAccountSheet: Install EdForge (S1-20)', () => {
  const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
  const standalone = (on: boolean) =>
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: on && q === '(display-mode: standalone)', addEventListener() {}, removeEventListener() {} }))
  const promptEvent = () => {
    const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
    event.prompt = vi.fn(async () => undefined)
    event.userChoice = Promise.resolve({ outcome: 'accepted' })
    return event
  }

  beforeEach(() => listenForInstallPrompt())
  afterEach(() => {
    resetInstallPrompt()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('Chrome: a quiet row that opens the browser\'s own prompt, then goes away', async () => {
    standalone(false)
    const sheet = await openSheet(PERSONAS.teacher)
    expect(within(sheet).queryByRole('button', { name: 'Install EdForge' })).toBeNull()
    const event = promptEvent()
    act(() => {
      window.dispatchEvent(event)
    })
    const row = await within(sheet).findByRole('button', { name: 'Install EdForge' })
    await act(async () => {
      fireEvent.click(row)
    })
    expect(event.prompt).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(within(sheet).queryByRole('button', { name: 'Install EdForge' })).toBeNull())
  })

  it('iOS Safari: the row shows how, Share then Add to Home Screen, and Back returns', async () => {
    standalone(false)
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE_SAFARI)
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('button', { name: 'Install EdForge' }))
    expect(await within(sheet).findByRole('heading', { level: 2, name: 'Add EdForge to your Home Screen' })).toBeInTheDocument()
    const steps = within(within(sheet).getByRole('list', { name: 'Add EdForge to your Home Screen' })).getAllByRole('listitem')
    expect(steps.map((li) => li.textContent)).toEqual(["Tap Share in Safari's toolbar", 'Choose Add to Home Screen'])
    fireEvent.click(within(sheet).getByRole('button', { name: 'Account' }))
    expect(await within(sheet).findByRole('heading', { level: 2, name: 'Your account' })).toBeInTheDocument()
  })

  it('from the home screen (standalone): no row, even with a prompt kept', async () => {
    standalone(true)
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE_SAFARI)
    act(() => {
      window.dispatchEvent(promptEvent())
    })
    const sheet = await openSheet(PERSONAS.teacher)
    expect(within(sheet).queryByRole('button', { name: 'Install EdForge' })).toBeNull()
  })

  it('reads in Nepali', async () => {
    standalone(false)
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE_SAFARI)
    await i18n.changeLanguage('ne')
    const sheet = await openSheet(PERSONAS.teacher)
    fireEvent.click(within(sheet).getByRole('button', { name: 'EdForge इन्स्टल गर्नुहोस्' }))
    expect(await within(sheet).findByRole('heading', { level: 2, name: 'EdForge लाई होम स्क्रिनमा राख्नुहोस्' })).toBeInTheDocument()
  })
})
