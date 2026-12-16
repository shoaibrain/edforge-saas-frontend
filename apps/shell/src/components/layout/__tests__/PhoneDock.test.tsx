/**
 * The glass dock (#759, spec §4): its levels, names, badges, account circle,
 * module switcher, press and hold, and scroll condensing. Landscape keeps its
 * inline tabs, with no account circle.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { MouseEvent, ReactNode } from 'react'
import { Check, Mail } from 'lucide-react'
import { initI18n } from '@edforge/i18n'
import { publishPhoneChrome, type PhoneChromeHandle } from '@edforge/config/phone-chrome'

const state = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  path: '/home',
  search: {} as Record<string, unknown>,
  hidden: [] as string[],
  counts: {} as Record<string, number | undefined>,
  canGoBack: false,
}))
const router = vi.hoisted(() => ({ go: vi.fn(), navigate: vi.fn(), back: vi.fn(), preload: vi.fn() }))
const trip = vi.hoisted(() => ({ returnToAccount: vi.fn((_path: string) => false) }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, onClick, activeOptions, ...rest }: { to: string; children: ReactNode; onClick?: (e: MouseEvent) => void; activeOptions?: { exact?: boolean } }) => (
    <a
      href={to}
      {...rest}
      // Like TanStack's Link: a fuzzy match (unless exact) marks the link current, over the caller's own aria-current.
      {...(state.path === to || (!activeOptions?.exact && state.path.startsWith(`${to}/`)) ? { 'aria-current': 'page' as const, 'data-status': 'active' } : {})}
      onClick={(e) => {
        onClick?.(e)
        // TanStack's Link skips navigation when a handler prevented the click.
        if (!e.defaultPrevented) router.go(to)
        e.preventDefault()
      }}
    >
      {children}
    </a>
  ),
  useNavigate: () => router.navigate,
  useRouter: () => ({ history: { canGoBack: () => state.canGoBack, back: router.back } }),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: state.path, search: state.search } }),
}))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../hooks/useSecureNavItems', () => ({
  useSecureNavGroups: (groups: Array<{ items: Array<{ id: string }> }>) =>
    groups.map((g) => ({ ...g, items: g.items.filter((i) => !state.hidden.includes(i.id)) })).filter((g) => g.items.length > 0),
}))
vi.mock('../../../hooks/useDockCounts', () => ({ useDockCounts: () => state.counts }))
vi.mock('../../../hooks/useSidebarModule', () => ({ usePathname: () => state.path }))
vi.mock('../../../lib/app-modules', () => ({ preloadAppModule: router.preload }))
vi.mock('../PhoneAccountSheet', () => ({
  PhoneAccountSheet: ({ open, label }: { open: boolean; label: string }) => (open ? <div role="dialog" aria-label={label} /> : <div data-account-sheet="" hidden />),
}))
vi.mock('@edforge/config/account-sheet', async (actual) => ({ ...(await actual<object>()), returnToAccount: trip.returnToAccount }))

import { TabBar } from '../TabBar'
import { PhoneDock } from '../PhoneDock'

const ADMIN = { userId: 'u-1', name: 'Asha Admin', displayName: 'Asha Admin', globalRole: 'TenantAdmin', assignments: {} }
const TEACHER = { userId: 'u-2', name: 'Tara Teacher', displayName: 'Tara Teacher', globalRole: 'StandardUser', assignments: { 'school-1': 'Teacher' } }
const STUDENT = { userId: 'u-3', name: 'Sita Student', displayName: 'Sita Student', globalRole: 'StandardUser', assignments: { 'school-1': 'Student' } }

let chrome: PhoneChromeHandle | null = null

function at(path: string, user: Record<string, unknown> = ADMIN, extra: Partial<typeof state> = {}) {
  Object.assign(state, { path, user, search: {}, hidden: [], counts: {}, canGoBack: false }, extra)
}

function renderDock() {
  return render(
    <>
      <main id="main-content" />
      <PhoneDock />
    </>,
  )
}

function scrollPane(top: number) {
  const pane = document.getElementById('main-content')!
  Object.defineProperty(pane, 'scrollTop', { value: top, configurable: true })
  act(() => {
    fireEvent.scroll(pane)
  })
}

const linkNames = (nav: HTMLElement) => within(nav).getAllByRole('link', { hidden: true }).map((a) => a.getAttribute('aria-label'))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(async () => {
  cleanup()
  chrome?.release()
  chrome = null
  vi.useRealTimers()
  vi.clearAllMocks()
  await initI18n().changeLanguage('en')
})

describe('Level 1', () => {
  it('an admin on Today: Today, Academics, People, Finance, then the account circle', () => {
    at('/home')
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    expect(linkNames(dock)).toEqual(['Today', 'Academics', 'People', 'Finance'])
    expect(within(dock).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
    // Icon-led: only the active place shows its name.
    expect(within(dock).getByRole('link', { name: 'Today' })).toHaveTextContent('Today')
    expect(screen.getByRole('button', { name: 'Account' })).toBeInTheDocument()
    expect(document.querySelector('[data-dock="root"]')).not.toBeNull()
  })

  it('a badge reads with its place: "People, 6 need you"', () => {
    at('/home', ADMIN, { counts: { staffCantSignIn: 6, classesNotMarked: 1 } })
    renderDock()
    const people = screen.getByRole('link', { name: 'People, 6 need you' })
    expect(people.querySelector('[data-dock-badge]')).toHaveTextContent('6')
    expect(screen.getByRole('link', { name: 'Academics, 1 needs you' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Finance' }).querySelector('[data-dock-badge]')).toBeNull()
  })

  it('a badge over 99 reads 99+, and Nepali names and digits are used in Nepali', async () => {
    at('/home', ADMIN, { counts: { staffCantSignIn: 140, classesNotMarked: 6 } })
    await act(async () => {
      await initI18n().changeLanguage('ne')
    })
    renderDock()
    const wide = screen.getByRole('link', { name: 'व्यक्तिहरू, १४० तपाईंले हेर्नुपर्ने' }).querySelector('[data-dock-badge]')
    expect(wide).toHaveTextContent('९९+')
    // A three-figure badge ends at its tab's edge; one or two figures sit at the icon's corner.
    expect(wide).toHaveClass('-right-2.75')
    expect(wide).not.toHaveClass('left-3.5')
    expect(screen.getByRole('link', { name: 'शैक्षिक, ६ तपाईंले हेर्नुपर्ने' }).querySelector('[data-dock-badge]')).toHaveClass('left-3.5')
    expect(screen.getByRole('link', { name: 'शैक्षिक, ६ तपाईंले हेर्नुपर्ने' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'खाता' })).toBeInTheDocument()
  })

  it('the account circle reads "Account" and opens the account sheet', () => {
    at('/home')
    renderDock()
    const account = screen.getByRole('button', { name: 'Account' })
    expect(account).toHaveAttribute('aria-haspopup', 'dialog')
    expect(account.querySelector('[data-initials="AA"]')).not.toBeNull()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(account)
    expect(screen.getByRole('dialog', { name: 'Your account, Asha Admin' })).toBeInTheDocument()
    expect(account).toHaveAttribute('aria-expanded', 'true')
  })

  it('a place the role cannot open is not shown (the sidebar ABAC filter)', () => {
    at('/home', ADMIN, { hidden: ['finance'] })
    renderDock()
    expect(linkNames(screen.getByRole('navigation', { name: 'Main' }))).toEqual(['Today', 'Academics', 'People'])
  })

  it('a teacher keeps Level 1 inside Academics: Today, Classrooms, Students', () => {
    at('/academics/classrooms', TEACHER, { counts: { classesNotMarked: 2 } })
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    expect(linkNames(dock)).toEqual(['Today', 'Classrooms', 'Students'])
    expect(within(dock).getByRole('link', { name: 'Classrooms' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('button', { name: /Back to Today/ })).not.toBeInTheDocument()
  })

  it('pressing a module place fetches that module first', () => {
    at('/home')
    renderDock()
    fireEvent.pointerDown(screen.getByRole('link', { name: 'People' }))
    expect(router.preload).toHaveBeenCalledWith('people')
  })
})

describe('Level 2', () => {
  it('an admin in Academics: the lead circle, then Overview, Students, Classes, Exams', () => {
    at('/academics/students/stu-1', ADMIN, { counts: { classesNotMarked: 3 } })
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Academics sections' })
    expect(linkNames(dock)).toEqual(['Overview', 'Students', 'Classes, 3 need you', 'Exams'])
    expect(within(dock).getByRole('link', { name: 'Students' })).toHaveAttribute('aria-current', 'page')
    // Only the active place is current: the router's own match must not also mark Overview.
    expect(within(dock).getAllByRole('link', { current: 'page' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Account' })).not.toBeInTheDocument()
    expect(document.querySelector('[data-dock="module"]')).not.toBeNull()
  })

  it('the lead circle goes to Today', () => {
    at('/finance/invoices')
    renderDock()
    fireEvent.click(screen.getByRole('button', { name: 'Back to Today. Press and hold to switch module' }))
    expect(router.navigate).toHaveBeenCalledWith({ to: '/home' })
  })

  it('holding the lead circle opens the switcher, and that press does not navigate', () => {
    vi.useFakeTimers()
    at('/people/staff')
    renderDock()
    const lead = screen.getByRole('button', { name: /Back to Today/ })
    fireEvent.pointerDown(lead)
    act(() => {
      vi.advanceTimersByTime(420)
    })
    fireEvent.pointerUp(lead)
    fireEvent.click(lead)
    expect(router.navigate).not.toHaveBeenCalled()
    const menu = screen.getByRole('menu', { name: 'Go to' })
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Today', 'Academics', 'People', 'Finance'])
    expect(lead).toHaveAttribute('aria-expanded', 'true')

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Finance' }))
    expect(router.go).toHaveBeenCalledWith('/finance')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('the switcher lists only the modules the role may open, and Escape closes it', () => {
    at('/academics', ADMIN, { hidden: ['finance'] })
    renderDock()
    const lead = screen.getByRole('button', { name: /Back to Today/ })
    fireEvent.keyDown(lead, { key: 'ArrowUp' })
    const menu = screen.getByRole('menu')
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Today', 'Academics', 'People'])
    expect(within(menu).getAllByRole('menuitem')[0]).toHaveFocus()
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(within(menu).getAllByRole('menuitem')[1]).toHaveFocus()
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(lead).toHaveFocus()
  })
})

describe('Vice principal and support staff tabs', () => {
  const as = (role: string) => ({ userId: 'u-9', name: 'Vik', displayName: 'Vik', globalRole: 'StandardUser', assignments: { 'school-1': role } })
  it.each([
    ['VicePrincipal', ['Today', 'Academics', 'People', 'Calendar']],
    ['Staff', ['Today', 'Calendar', 'People']],
  ])('%s: %j', (role, names) => {
    at('/home', as(role))
    renderDock()
    expect(linkNames(screen.getByRole('navigation', { name: 'Main' }))).toEqual(names)
  })
})

describe('Names and taps', () => {
  it('every tab shows its name, and a long press opens no context menu', () => {
    at('/home')
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    for (const name of ['Today', 'Academics', 'People', 'Finance']) {
      expect(dock.querySelector(`[data-dock-tab]:not([aria-hidden])`)).not.toBeNull()
      expect(within(dock).getByRole('link', { name })).toHaveTextContent(name)
    }
    expect(dock.querySelector('[data-dock-peek]')).toBeNull()
    for (const el of [screen.getByRole('link', { name: 'People' }), screen.getByRole('link', { name: 'Today' })]) {
      expect(fireEvent.contextMenu(el)).toBe(false)
    }
  })

  it('a tap while the content is still moving does nothing; after 120 ms still it navigates', () => {
    vi.useFakeTimers()
    at('/home')
    renderDock()
    const people = screen.getByRole('link', { name: 'People' })
    scrollPane(200)
    act(() => {
      vi.advanceTimersByTime(119)
    })
    fireEvent.click(people)
    expect(router.go).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    fireEvent.click(people)
    expect(router.go).toHaveBeenCalledWith('/people')
  })
})

describe('Scroll condenses the dock', () => {
  it('scrolling down lowers the tabs and fades the names without moving them; scrolling up restores', () => {
    at('/home', ADMIN, { counts: { staffCantSignIn: 2 } })
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    const account = screen.getByRole('button', { name: 'Account' })
    const tabIds = () => [...dock.querySelectorAll('[data-dock-tab]')].map((el) => el.getAttribute('data-dock-tab'))
    const before = tabIds()
    expect(dock).not.toHaveAttribute('data-condensed')

    scrollPane(200)
    expect(dock).toHaveAttribute('data-condensed')
    expect(account).toHaveAttribute('aria-hidden', 'true')
    expect(tabIds()).toEqual(before)
    expect(dock.querySelector('[data-dock-tab="people"]')).not.toHaveAttribute('aria-hidden')
    expect(dock.querySelector('[data-dock-tab="people"] [data-dock-name]')?.className).toContain('opacity-0')

    scrollPane(150)
    expect(dock).not.toHaveAttribute('data-condensed')
    expect(account).not.toHaveAttribute('aria-hidden')
  })

  it('stopping for a second restores the dock, and near the top it is always full', () => {
    vi.useFakeTimers()
    at('/academics/students')
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Academics sections' })
    scrollPane(300)
    expect(dock).toHaveAttribute('data-condensed')
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(dock).not.toHaveAttribute('data-condensed')

    scrollPane(400)
    expect(dock).toHaveAttribute('data-condensed')
    scrollPane(10)
    expect(dock).not.toHaveAttribute('data-condensed')
  })

  it('a dock with no active place does not condense', () => {
    at('/schools')
    renderDock()
    scrollPane(300)
    expect(screen.getByRole('navigation', { name: 'Main' })).not.toHaveAttribute('data-condensed')
  })
})

describe('Context circle', () => {
  it('is the account until a root page publishes an action that has scrolled out of view', () => {
    const take = vi.fn()
    at('/home')
    chrome = publishPhoneChrome({ chrome: 'root', title: 'Today', hideTabBar: false, primaryAction: { label: 'Take attendance', onPress: take }, primaryActionInView: true })
    renderDock()
    expect(screen.getByRole('button', { name: 'Account' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Take attendance' })).toBeNull()
    act(() => {
      chrome?.update({ chrome: 'root', title: 'Today', hideTabBar: false, primaryAction: { label: 'Take attendance', onPress: take }, primaryActionInView: false })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Take attendance' }))
    expect(take).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Account' })).toBeNull()
  })
})

describe('Pushed', () => {
  it('a classroom: the lead circle goes back, and the screen’s actions fill the dock', () => {
    const take = vi.fn()
    const message = vi.fn()
    at('/academics/classrooms/cls-1', ADMIN, { canGoBack: true })
    chrome = publishPhoneChrome({
      chrome: 'pushed',
      title: '5 A',
      hideTabBar: false,
      primaryAction: { label: 'Take attendance', icon: Check, onPress: take },
      secondaryAction: { label: 'Message', icon: Mail, onPress: message },
    })
    renderDock()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Take attendance' }))
    expect(take).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Message' }))
    expect(message).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(router.back).toHaveBeenCalledTimes(1)
  })

  it('with no history, back goes to the parent; with no published action, back is all there is', () => {
    at('/academics/classrooms/cls-1')
    renderDock()
    expect(document.querySelector('[data-dock-primary]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(router.navigate).toHaveBeenCalledWith({ to: '/academics/classrooms' })
    expect(router.back).not.toHaveBeenCalled()
  })

  it('one back per screen: when the page’s own bar goes back, the dock keeps only the actions', () => {
    const take = vi.fn()
    at('/academics/classrooms/cls-1', ADMIN, { canGoBack: true })
    chrome = publishPhoneChrome({ chrome: 'pushed', title: '5 A', hideTabBar: false, back: true, primaryAction: { label: 'Take attendance', icon: Check, onPress: take } })
    renderDock()
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Take attendance' }))
    expect(take).toHaveBeenCalledTimes(1)
  })

  it('a Settings page: the shell’s "‹ Settings" is the back, so the dock draws none', () => {
    at('/settings/preferences')
    renderDock()
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
  })

  it('a disabled action cannot be pressed', () => {
    const take = vi.fn()
    at('/academics/classrooms/cls-1')
    chrome = publishPhoneChrome({ chrome: 'pushed', title: '5 A', hideTabBar: false, primaryAction: { label: 'Take attendance', onPress: take, enabled: false } })
    renderDock()
    expect(screen.getByRole('button', { name: 'Take attendance' })).toBeDisabled()
  })
})

describe('The account sheet is there on every level (#760)', () => {
  it.each([
    ['Level 1', '/home', {}],
    ['Level 2', '/academics', {}],
    ['pushed', '/academics/setup/day', {}],
    ['hidden', '/finance/payments/record', {}],
  ])('%s keeps one sheet mounted, so a set-up row or "‹ Account" can open it', (_level, path, search) => {
    at(path, ADMIN, { search })
    renderDock()
    expect(document.querySelectorAll('[data-account-sheet]')).toHaveLength(1)
  })

  it('on the sheet’s trip, the pushed dock’s back is "‹ Account": the opener with the sheet, not history', () => {
    at('/academics/setup/day', ADMIN, { canGoBack: true })
    trip.returnToAccount.mockReturnValueOnce(true)
    renderDock()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(trip.returnToAccount).toHaveBeenCalledWith('/academics/setup/day')
    expect(router.back).not.toHaveBeenCalled()
    expect(router.navigate).not.toHaveBeenCalled()
  })

  it('reached any other way, a setup page goes back through history', () => {
    at('/academics/setup/day', ADMIN, { canGoBack: true })
    renderDock()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(router.back).toHaveBeenCalledTimes(1)
  })
})

describe('Hidden', () => {
  it.each([
    ['/academics/classrooms/cls-1', { mode: 'attendance' }],
    ['/finance/payments/record', {}],
  ])('the task screen %s has no dock', (path, search) => {
    at(path, ADMIN, { search })
    renderDock()
    expect(document.querySelector('[data-dock]')).toBeNull()
  })

  it('a screen that asks for no tab bar has no dock', () => {
    at('/home')
    chrome = publishPhoneChrome({ title: 'Today', hideTabBar: true })
    renderDock()
    expect(document.querySelector('[data-dock]')).toBeNull()
  })
})

describe('Students and parents', () => {
  it('keep their portal tabs in the same glass, with the account circle', () => {
    at('/home', STUDENT)
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    expect(within(dock).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Account' })).toBeInTheDocument()
    expect(document.querySelector('[data-dock="portal"]')).not.toBeNull()
  })
})

describe('Landscape', () => {
  it('the inline tabs have no account circle', () => {
    at('/home')
    render(<TabBar layout="inline" />)
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Account' })).not.toBeInTheDocument()
  })
})
