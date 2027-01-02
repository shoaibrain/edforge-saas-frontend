/**
 * The glass dock (#759, spec §4; FS-6 kit `dock()`): one clear-glass row of
 * the capsule of places, search once a surface registers, and you. Its
 * levels, names, badges, the Today circle's area switch, press and hold,
 * scroll condensing and fitDock. Landscape keeps its inline tabs, with no
 * account circle.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import type { MouseEvent, ReactNode } from 'react'
import { Check, Mail } from 'lucide-react'
import { initI18n } from '@edforge/i18n'
import { publishPhoneChrome, type PhoneChromeHandle } from '@edforge/config/phone-chrome'
import { registerSearch } from '@edforge/config/search-channel'
import { dockOwnsBack, dockOwnsSearch, publishDockPlace, type DockPlace as PagePlace, type DockPlaceHandle } from '@edforge/config/dock-place'

const state = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  path: '/home',
  search: {} as Record<string, unknown>,
  hidden: [] as string[],
  counts: {} as Record<string, number | undefined>,
  needs: new Map<string, number>(),
  canGoBack: false,
  v2: false,
}))
const router = vi.hoisted(() => ({ go: vi.fn(), navigate: vi.fn(), back: vi.fn(), push: vi.fn(), preload: vi.fn() }))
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
  useRouter: () => ({ history: { canGoBack: () => state.canGoBack, back: router.back, push: router.push } }),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: state.path, href: state.path, search: state.search } }),
}))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../hooks/useSecureNavItems', () => ({
  useSecureNavGroups: (groups: Array<{ items: Array<{ id: string }> }>) =>
    groups.map((g) => ({ ...g, items: g.items.filter((i) => !state.hidden.includes(i.id)) })).filter((g) => g.items.length > 0),
}))
vi.mock('../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => undefined }))
// The v1 dock's tests run with the v2 frame off; the v2 frame's own block turns it on.
vi.mock('../../../config/nav-v2', async (actual) => ({ ...(await actual<object>()), v2FrameOn: () => state.v2 }))
vi.mock('../../../hooks/useDockCounts', () => ({ useDockCounts: () => state.counts }))
vi.mock('../../../hooks/useV2Needs', () => ({ useV2Needs: () => state.needs }))
vi.mock('../../../hooks/useSidebarModule', () => ({ usePathname: () => state.path }))
vi.mock('../../../lib/app-modules', () => ({ preloadAppModule: router.preload }))
vi.mock('../AccountSheet', () => ({
  AccountSheet: ({ open, label }: { open: boolean; label: string }) => (open ? <div role="dialog" aria-label={label} /> : <div data-account-sheet="" hidden />),
}))
vi.mock('@edforge/config/account-sheet', async (actual) => ({ ...(await actual<object>()), returnToAccount: trip.returnToAccount }))

import { Dock, type DockDevice } from '../Dock'
import { namePage, resetPageTrail, visitPage } from '../../../lib/page-trail'
import { shellScroll } from '@edforge/ui'

const ADMIN = { userId: 'u-1', name: 'Asha Admin', displayName: 'Asha Admin', globalRole: 'TenantAdmin', assignments: {} }
const TEACHER = { userId: 'u-2', name: 'Tara Teacher', displayName: 'Tara Teacher', globalRole: 'StandardUser', assignments: { 'school-1': 'Teacher' } }
const PARENT = { userId: 'u-4', name: 'Pooja Parent', displayName: 'Pooja Parent', globalRole: 'StandardUser', assignments: { 'school-1': 'Parent' } }
const STUDENT = { userId: 'u-3', name: 'Sita Student', displayName: 'Sita Student', globalRole: 'StandardUser', assignments: { 'school-1': 'Student' } }

let chrome: PhoneChromeHandle | null = null

function at(path: string, user: Record<string, unknown> = ADMIN, extra: Partial<typeof state> = {}) {
  Object.assign(state, { path, user, search: {}, hidden: [], counts: {}, needs: new Map(), canGoBack: false, v2: false }, extra)
}

function renderDock(device: DockDevice = 'phone') {
  return render(
    <>
      <main id="main-content" />
      <Dock device={device} />
    </>,
  )
}

const row = () => document.querySelector('[data-dock]') as HTMLElement

function scrollPane(top: number) {
  const pane = document.getElementById('main-content')!
  Object.defineProperty(pane, 'scrollTop', { value: top, configurable: true })
  act(() => {
    fireEvent.scroll(pane)
    shellScroll.flush()
  })
}

const linkNames = (nav: HTMLElement) => within(nav).getAllByRole('link', { hidden: true }).map((a) => a.getAttribute('aria-label') ?? a.textContent)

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
  it('an admin on Today: Today, Academics, People, Finance in the capsule, then you', () => {
    at('/home')
    renderDock()
    // The whole dock is the main navigation; the places are a group in it (kit 2.0.2).
    expect(screen.getByRole('navigation', { name: 'Main' })).toBe(row())
    const dock = screen.getByRole('group', { name: 'Main' })
    expect(dock).toHaveClass('ef-dock-cap', 'ef-glass-clear')
    expect(linkNames(dock)).toEqual(['Today', 'Academics', 'People', 'Finance'])
    expect(within(dock).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
    expect(dock.querySelector('[data-dock-tab="home"] svg.ef-dg')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Your account, Asha Admin' })).toBeInTheDocument()
    expect(row()).toHaveAttribute('data-dock', 'root')
    expect(row()).toHaveClass('ef-dock')
  })

  it('a badge reads with its place: "People 6, need you"', () => {
    at('/home', ADMIN, { counts: { staffCantSignIn: 6, classesNotMarked: 1 } })
    renderDock()
    const people = screen.getByRole('link', { name: 'People 6, need you' })
    expect(people.querySelector('[data-dock-badge]')).toHaveTextContent('6')
    expect(people.querySelector('[data-dock-badge]')).toHaveClass('ef-dock-badge')
    expect(screen.getByRole('link', { name: 'Academics 1, needs you' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Finance' }).querySelector('[data-dock-badge]')).toBeNull()
  })

  it('a badge over 99 reads 99+ on the badge and in the name, and Nepali names and digits are used in Nepali', async () => {
    at('/home', ADMIN, { counts: { staffCantSignIn: 140, classesNotMarked: 6 } })
    await act(async () => {
      await initI18n().changeLanguage('ne')
    })
    renderDock()
    expect(screen.getByRole('link', { name: 'व्यक्तिहरू ९९+, तपाईंले हेर्नुपर्ने' }).querySelector('[data-dock-badge]')).toHaveTextContent('९९+')
    expect(screen.getByRole('link', { name: 'शैक्षिक ६, तपाईंले हेर्नुपर्ने' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'तपाईंको खाता, Asha Admin' })).toBeInTheDocument()
  })

  it('you open the account sheet', () => {
    at('/home')
    renderDock()
    const you = screen.getByRole('button', { name: 'Your account, Asha Admin' })
    expect(you).toHaveAttribute('aria-haspopup', 'dialog')
    expect(you.querySelector('[data-initials="AA"]')).not.toBeNull()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(you)
    expect(screen.getByRole('dialog', { name: 'Your account, Asha Admin' })).toBeInTheDocument()
    expect(you).toHaveAttribute('aria-expanded', 'true')
  })

  it('a place the role cannot open is not shown (the sidebar ABAC filter)', () => {
    at('/home', ADMIN, { hidden: ['finance'] })
    renderDock()
    expect(linkNames(screen.getByRole('navigation', { name: 'Main' }))).toEqual(['Today', 'Academics', 'People'])
  })

  it('a teacher keeps Level 1 inside Academics: Today, Classes, Students, Calendar', () => {
    at('/academics/classrooms', TEACHER, { counts: { classesNotMarked: 2 } })
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    expect(linkNames(dock)).toEqual(['Today', 'Classes', 'Students', 'Calendar'])
    expect(within(dock).getByRole('link', { name: /^Classes/ })).toHaveAttribute('aria-current', 'page')
    expect(document.querySelector('[data-dock-home]')).toBeNull()
  })

  it('pressing a module place fetches that module first', () => {
    at('/home')
    renderDock()
    fireEvent.pointerDown(screen.getByRole('link', { name: 'People' }))
    expect(router.preload).toHaveBeenCalledWith('people')
  })
})

describe('Search (DK-13)', () => {
  it('draws no circle until a search surface registers; then the circle opens it', () => {
    at('/home')
    renderDock()
    expect(screen.queryByRole('button', { name: 'Search' })).not.toBeInTheDocument()
    const handler = vi.fn()
    let unregister = () => {}
    act(() => {
      unregister = registerSearch(handler)
    })
    const search = screen.getByRole('button', { name: 'Search' })
    expect(search).toHaveAttribute('aria-keyshortcuts', 'Meta+K Control+K /')
    expect(search).toHaveAttribute('aria-haspopup', 'dialog')
    const parts = [...row().children].filter((el) => el.hasAttribute('data-dock-part'))
    expect(parts.indexOf(search)).toBe(parts.length - 2)
    fireEvent.click(search)
    expect(handler).toHaveBeenCalledTimes(1)
    act(() => unregister())
    expect(screen.queryByRole('button', { name: 'Search' })).not.toBeInTheDocument()
  })

  it('while its circle is on screen the dock is the page\'s search, so a list draws no field of its own', () => {
    at('/academics/students')
    const unregister = registerSearch(() => {})
    const { unmount } = renderDock()
    expect(row()).toHaveAttribute('data-dock', 'module')
    expect(dockOwnsSearch()).toBe(true)
    unmount()
    expect(dockOwnsSearch()).toBe(false)
    renderDock('ipad')
    expect(dockOwnsSearch()).toBe(true)
    cleanup()
    act(() => unregister())
    renderDock()
    expect(dockOwnsSearch()).toBe(false)
  })

  it('a list choosing rows keeps it; a pushed screen and a task, with no circle, do not own search', () => {
    const unregister = registerSearch(() => {})
    at('/academics/students')
    chrome = publishPhoneChrome({ title: 'Students', hideTabBar: false, back: { label: 'Done', onPress: () => {} }, primaryAction: { label: 'Message', icon: Mail, onPress: () => {} } })
    renderDock()
    expect(row()).toHaveAttribute('data-dock', 'pushed')
    expect(dockOwnsSearch()).toBe(true)
    cleanup()
    chrome.release()
    chrome = null
    at('/academics/classrooms/cls-1', ADMIN, { canGoBack: true })
    chrome = publishPhoneChrome({ chrome: 'pushed', title: '5 A', hideTabBar: false, primaryAction: { label: 'Take attendance', icon: Check, onPress: () => {} } })
    renderDock()
    expect(row()).toHaveAttribute('data-dock', 'pushed')
    expect(dockOwnsSearch()).toBe(false)
    cleanup()
    chrome.release()
    chrome = null
    at('/finance/counter')
    renderDock()
    expect(document.querySelector('[data-dock]')).toBeNull()
    expect(dockOwnsSearch()).toBe(false)
    act(() => unregister())
  })

  it('reads "खोज्नुहोस्" in Nepali', async () => {
    await act(async () => {
      await initI18n().changeLanguage('ne')
    })
    at('/home')
    const unregister = registerSearch(() => {})
    renderDock()
    expect(screen.getByRole('button', { name: 'खोज्नुहोस्' })).toBeInTheDocument()
    act(() => unregister())
  })
})

describe('Level 2', () => {
  it('an admin in Academics on a phone: the Today circle, then Overview, Students, Classes, Exams; you are in the top bar', () => {
    at('/academics/students/stu-1', ADMIN, { counts: { classesNotMarked: 3 } })
    renderDock()
    const dock = screen.getByRole('group', { name: 'Academics' })
    expect(linkNames(dock)).toEqual(['Overview', 'Students', 'Classes 3, need you', 'Exams'])
    expect(within(dock).getByRole('link', { name: 'Students' })).toHaveAttribute('aria-current', 'page')
    // Only the active place is current: the router's own match must not also mark Overview.
    expect(within(dock).getAllByRole('link', { current: 'page' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /Your account/ })).not.toBeInTheDocument()
    expect(row()).toHaveAttribute('data-dock', 'module')
    expect(row().firstElementChild?.querySelector('[data-dock-home] svg.ef-dg')).not.toBeNull()
  })

  it('on an iPad you stay at the end of the dock', () => {
    at('/academics/students', ADMIN)
    renderDock('ipad')
    expect(row()).toHaveAttribute('data-device', 'ipad')
    expect(screen.getByRole('button', { name: 'Your account, Asha Admin' })).toBeInTheDocument()
  })

  it('the Today circle goes to Today, and says how to switch', () => {
    at('/finance/invoices')
    renderDock()
    const today = screen.getByRole('button', { name: 'Today' })
    expect(today).toHaveAttribute('aria-haspopup', 'menu')
    expect(today).toHaveAccessibleDescription('Press and hold, or press the up arrow, to go to another area')
    fireEvent.click(today)
    expect(router.navigate).toHaveBeenCalledWith({ to: '/home' })
  })

  it('holding the Today circle opens the switcher, and that press does not navigate', () => {
    vi.useFakeTimers()
    at('/people/staff')
    renderDock()
    const lead = screen.getByRole('button', { name: 'Today' })
    fireEvent.pointerDown(lead)
    act(() => {
      vi.advanceTimersByTime(420)
    })
    fireEvent.pointerUp(lead)
    fireEvent.click(lead)
    expect(router.navigate).not.toHaveBeenCalled()
    const menu = screen.getByRole('menu', { name: 'Go to' })
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Today', 'Academics', 'People', 'Finance'])
    for (const item of within(menu).getAllByRole('menuitem')) expect(item.querySelector('svg')).not.toBeNull()
    expect(lead).toHaveAttribute('aria-expanded', 'true')

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Finance' }))
    expect(router.go).toHaveBeenCalledWith('/finance')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('the switcher lists only the modules the role may open, and Escape closes it', () => {
    at('/academics', ADMIN, { hidden: ['finance'] })
    renderDock()
    const lead = screen.getByRole('button', { name: 'Today' })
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
  it('every tab shows its name under its glyph, and a long press opens no context menu', () => {
    at('/home')
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    for (const name of ['Today', 'Academics', 'People', 'Finance']) {
      expect(within(dock).getByRole('link', { name }).querySelector('[data-dock-name]')).toHaveTextContent(name)
    }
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
  it('scrolling down condenses the whole row in place; scrolling up restores', () => {
    at('/home', ADMIN, { counts: { staffCantSignIn: 2 } })
    renderDock()
    const tabIds = () => [...row().querySelectorAll('[data-dock-tab]')].map((el) => el.getAttribute('data-dock-tab'))
    const before = tabIds()
    expect(row()).not.toHaveAttribute('data-condensed')

    scrollPane(200)
    expect(row()).toHaveAttribute('data-condensed')
    expect(tabIds()).toEqual(before)
    expect(screen.getByRole('button', { name: 'Your account, Asha Admin' })).not.toHaveAttribute('aria-hidden')

    scrollPane(150)
    expect(row()).not.toHaveAttribute('data-condensed')
  })

  it('stopping for a second restores the dock, and near the top it is always full', () => {
    vi.useFakeTimers()
    at('/academics/students')
    renderDock()
    scrollPane(300)
    expect(row()).toHaveAttribute('data-condensed')
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(row()).not.toHaveAttribute('data-condensed')

    scrollPane(400)
    expect(row()).toHaveAttribute('data-condensed')
    scrollPane(10)
    expect(row()).not.toHaveAttribute('data-condensed')
  })

  it('a dock with no active place does not condense', () => {
    at('/schools')
    renderDock()
    scrollPane(300)
    expect(row()).not.toHaveAttribute('data-condensed')
  })
})

describe('fitDock (DK-13)', () => {
  /** A 320 px phone: the capsule overflows at rest; `tight` is enough when `fitsTight`, else the words fold. */
  function narrow(fitsTight: boolean) {
    const width = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
      if (!this.classList.contains('ef-dock-cap')) return 0
      const tight = this.closest('.ef-dock')?.classList.contains('dk-tight')
      return tight && fitsTight ? 200 : 260
    })
    const client = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('ef-dock-cap') ? 200 : 0
    })
    return () => {
      width.mockRestore()
      client.mockRestore()
    }
  }

  it.each([
    [true, 'dk-tight'],
    [false, 'dk-tight dk-fold'],
  ])('a row that runs past the screen tightens, and folds its words when tight is not enough (fits tight: %s)', (fitsTight, cls) => {
    const restore = narrow(fitsTight)
    at('/home')
    renderDock()
    expect(row()).toHaveClass(cls)
    expect(row()).not.toHaveClass('dk-measure')
    restore()
  })

  it('measures again when the text size changes', () => {
    let resized = () => {}
    const Observer = window.ResizeObserver
    window.ResizeObserver = class extends Observer {
      constructor(cb: ResizeObserverCallback) {
        super(cb)
        resized = () => cb([], this)
      }
    }
    at('/home')
    renderDock()
    expect(row().className).not.toMatch(/dk-/)
    const restore = narrow(false)
    act(() => resized())
    expect(row()).toHaveClass('dk-tight dk-fold')
    restore()
    window.ResizeObserver = Observer
  })

  it('a row that fits stays as drawn, and an iPad never measures', () => {
    at('/home')
    renderDock()
    expect(row().className).not.toMatch(/dk-/)
    cleanup()
    const restore = narrow(false)
    renderDock('ipad')
    expect(row().className).not.toMatch(/dk-/)
    restore()
  })
})

describe('You stay you (DK-10)', () => {
  it('a root page that publishes an action does not swap you out', () => {
    const take = vi.fn()
    at('/home')
    chrome = publishPhoneChrome({ chrome: 'root', title: 'Today', hideTabBar: false, primaryAction: { label: 'Take attendance', onPress: take }, primaryActionInView: false })
    renderDock()
    expect(screen.getByRole('button', { name: 'Your account, Asha Admin' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Take attendance' })).toBeNull()
  })
})

describe('Pushed', () => {
  it('a classroom: its page’s bar holds the back, and the screen’s actions fill the dock', () => {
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
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
    const primary = screen.getByRole('button', { name: 'Take attendance' })
    expect(primary).toHaveAttribute('data-filled')
    fireEvent.click(primary)
    expect(take).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Message' }))
    expect(message).toHaveBeenCalledTimes(1)
  })

  it('a pushed route whose page draws no bar keeps a back circle: with no history, back goes to the parent', () => {
    at('/academics/classrooms/cls-1')
    renderDock()
    expect(document.querySelector('[data-dock-primary]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(router.navigate).toHaveBeenCalledWith({ to: '/academics/classrooms' })
    expect(router.back).not.toHaveBeenCalled()
  })

  it("on a touch iPad the head carries the way back, so a pushed screen's dock holds only its actions (kit dock() pushed)", () => {
    at('/academics/classrooms/cls-1')
    renderDock('ipad')
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    cleanup()
    const take = vi.fn()
    at('/academics/classrooms/cls-1')
    chrome = publishPhoneChrome({ chrome: 'pushed', title: '5 A', hideTabBar: false, primaryAction: { label: 'Take attendance', onPress: take } })
    renderDock('ipad')
    fireEvent.click(screen.getByRole('button', { name: 'Take attendance' }))
    expect(take).toHaveBeenCalledOnce()
  })

  it('a root list in selection mode: Done and its action replace the places, and Done leaves', () => {
    const done = vi.fn()
    const message = vi.fn()
    at('/academics/students', ADMIN)
    chrome = publishPhoneChrome({
      chrome: 'root',
      title: '3 selected',
      hideTabBar: false,
      back: { label: 'Done', onPress: done },
      primaryAction: { label: 'Message 3 guardians', onPress: message },
    })
    renderDock()
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Message 3 guardians' }))
    expect(message).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(done).toHaveBeenCalledTimes(1)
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
    ['hidden', '/finance/counter', {}],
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
    ['/finance/counter', {}],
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
  for (const [who, user] of [['parent', PARENT], ['student', STUDENT]] as const) {
    for (const v2 of [true, false]) {
      it(`a ${who} on a class opened by its address goes back to Today, never the staff list (v2 frame ${v2 ? 'on' : 'off'})`, () => {
        at('/academics/classrooms/sec-1', user, { v2 })
        renderDock()
        fireEvent.click(screen.getByRole('button', { name: v2 ? 'Back to Today' : 'Back' }))
        expect(router.navigate).toHaveBeenCalledWith({ to: '/home' })
        expect(screen.queryByRole('button', { name: /Classes/ })).toBeNull()
      })
    }
  }

  const glyphOf = (link: HTMLElement) => link.querySelector('svg.ef-dg')
  it('a parent: Today, Fees, Calendar with their glyphs, then search and you; no More, no Messages', () => {
    at('/parent-portal/fees', PARENT)
    const unregister = registerSearch(() => {})
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    expect(linkNames(dock)).toEqual(['Today', 'Fees', 'Calendar'])
    for (const link of within(dock).getAllByRole('link')) expect(glyphOf(link)).not.toBeNull()
    expect(within(dock).getByRole('link', { name: 'Fees' })).toHaveAttribute('aria-current', 'page')
    expect(within(dock).getAllByRole('link', { current: 'page' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
    expect(screen.queryByText('Messages')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Search' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Your account, Pooja Parent' })).toBeInTheDocument()
    expect(row()).toHaveAttribute('data-dock', 'portal')
    act(() => unregister())
  })

  it('a student: Today and Calendar, with you', () => {
    at('/home', STUDENT)
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    expect(linkNames(dock)).toEqual(['Today', 'Calendar'])
    expect(within(dock).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Your account, Sita Student' })).toBeInTheDocument()
  })

  it('a place the family may not open is not shown', () => {
    at('/parent-portal', PARENT, { hidden: ['fees'] })
    renderDock()
    expect(linkNames(screen.getByRole('navigation', { name: 'Main' }))).toEqual(['Today', 'Calendar'])
  })
})

describe('The v2 frame (v2Frame): every role\'s places from the design, Calendar last', () => {
  const PRINCIPAL = { userId: 'u-5', name: 'Grace Principal', displayName: 'Grace Principal', globalRole: 'StandardUser', assignments: { 'school-1': 'Principal' } }
  const v2 = (path: string, user: Record<string, unknown>, extra: Partial<typeof state> = {}) => at(path, user, { v2: true, ...extra })

  it('an admin on Today: Today, Academics, People, Finance, then search and you', () => {
    v2('/home', ADMIN)
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    expect(linkNames(dock)).toEqual(['Today', 'Academics', 'People', 'Finance'])
    expect(within(dock).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
    expect(within(dock).getByRole('link', { name: 'Academics' })).toHaveAttribute('href', '/academics')
    expect(within(dock).getByRole('link', { name: 'People' })).toHaveAttribute('href', '/people/staff')
    expect(within(dock).getByRole('link', { name: 'Finance' })).toHaveAttribute('href', '/finance')
    expect(screen.getByRole('button', { name: 'Your account, Asha Admin' })).toBeInTheDocument()
    expect(row()).toHaveAttribute('data-dock', 'root')
  })

  it('a principal on Finance, with no place lit, still has a dock that condenses on scroll (DK-4)', () => {
    v2('/finance', PRINCIPAL)
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    expect(within(dock).queryByRole('link', { current: 'page' })).toBeNull()
    scrollPane(300)
    expect(row()).toHaveAttribute('data-condensed')
  })

  it('a principal inside Academics: the Today circle, then Overview, Students, Classes, Exams', () => {
    v2('/academics/exams', PRINCIPAL)
    renderDock()
    expect(row()).toHaveAttribute('data-dock', 'module')
    const dock = screen.getByRole('group', { name: 'Academics' })
    expect(linkNames(dock)).toEqual(['Overview', 'Students', 'Classes', 'Exams'])
    expect(within(dock).getByRole('link', { name: 'Exams' })).toHaveAttribute('aria-current', 'page')
  })

  it('a teacher: Today, Classes, Students, Calendar, with the classes not marked on Classes', () => {
    v2('/home', TEACHER, { needs: new Map([['classes', 2]]) })
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    expect(linkNames(dock)).toEqual(['Today', 'Classes 2, need you', 'Students', 'Calendar'])
  })

  it('a student: Today and Calendar until Messages lands on uat; a parent: Today, Fees and Calendar', () => {
    v2('/home', STUDENT)
    renderDock()
    expect(linkNames(screen.getByRole('navigation', { name: 'Main' }))).toEqual(['Today', 'Calendar'])
    cleanup()
    v2('/parent-portal', PARENT)
    renderDock()
    const dock = screen.getByRole('navigation', { name: 'Main' })
    expect(linkNames(dock)).toEqual(['Today', 'Fees', 'Calendar'])
    expect(within(dock).getByRole('link', { name: 'Today' })).toHaveAttribute('href', '/parent-portal')
    expect(within(dock).getByRole('link', { name: 'Calendar' })).toHaveAttribute('href', '/parent-portal/attendance')
    expect(within(dock).getByRole('link', { name: 'Fees' })).toHaveAttribute('href', '/parent-portal/fees')
  })

  it('the calendar lights Calendar in the role\'s own dock, never a pushed dock', () => {
    v2('/calendar', TEACHER)
    renderDock()
    expect(row()).toHaveAttribute('data-dock', 'root')
    expect(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Calendar' })).toHaveAttribute('aria-current', 'page')
  })
})

describe('A v2 list or record lays its own pieces in the dock (DK-16, kit contextDock)', () => {
  const PRINCIPAL = { userId: 'u-5', name: 'Grace Principal', displayName: 'Grace Principal', globalRole: 'StandardUser', assignments: { 'school-1': 'Principal' } }
  const ACCOUNTANT = { userId: 'u-6', name: 'Kevin Accountant', displayName: 'Kevin Accountant', globalRole: 'StandardUser', assignments: { 'school-1': 'Accountant' } }
  const VP = { userId: 'u-7', name: 'Vera Vice', displayName: 'Vera Vice', globalRole: 'StandardUser', assignments: { 'school-1': 'VicePrincipal' } }
  let place: DockPlaceHandle | null = null
  let unregister: (() => void) | null = null
  const v2 = (path: string, user: Record<string, unknown>) => at(path, user, { v2: true })
  const says = (value: PagePlace) => {
    place = publishDockPlace(value)
  }
  // A part's name: its own label, or the one control it wraps (a group of two reads as its words run together).
  const nameOf = (e: HTMLElement) => {
    const own = e.getAttribute('aria-label')
    if (own) return own
    const controls = e.querySelectorAll<HTMLElement>('button, a')
    const one = controls.length === 1 ? controls[0] : null
    return one ? (one.getAttribute('aria-label') ?? one.textContent?.trim()) : e.textContent?.trim()
  }
  const names = () => [...row().querySelectorAll<HTMLElement>(':scope > [data-dock-part], :scope > nav')].map(nameOf)

  beforeEach(() => {
    unregister = registerSearch(() => {})
  })
  afterEach(() => {
    cleanup()
    place?.release()
    place = null
    unregister?.()
  })

  it("a list with a job on a phone: Today, the area's places, the small + beside Search; the + does the job", () => {
    const admit = vi.fn()
    v2('/academics/students', PRINCIPAL)
    says({ shape: 'list', kind: 'Student', jobs: { 'Admit a student': { onPress: admit } } })
    renderDock()
    expect(row()).toHaveAttribute('data-dock', 'context')
    expect(names()).toEqual(['Today', 'Academics', 'Admit a student', 'Search'])
    expect(screen.getByRole('button', { name: 'Admit a student' })).toHaveAttribute('data-dock-raised')
    const today = screen.getByRole('button', { name: 'Today' })
    expect(today).toHaveAccessibleDescription('Press and hold, or press the up arrow, to go to another area')
    fireEvent.click(screen.getByRole('button', { name: 'Admit a student' }))
    expect(admit).toHaveBeenCalledOnce()
  })

  it('a list\'s search circle is named for what it finds, and is the list\'s search; a record with More owns none', () => {
    v2('/academics/students', PRINCIPAL)
    says({ shape: 'list', kind: 'Student', searchLabel: 'Name, ID or parent', jobs: { 'Admit a student': { onPress: () => {} } } })
    renderDock()
    expect(names()).toEqual(['Today', 'Academics', 'Admit a student', 'Name, ID or parent'])
    expect(dockOwnsSearch()).toBe(true)
    cleanup()
    place?.release()
    v2('/academics/students/s-1', PRINCIPAL)
    says({ shape: 'record', kind: 'Student', back: { label: 'Students' }, more: [{ label: 'Print report card', onPress: () => {} }] })
    renderDock()
    expect(names()).toEqual(['Back to Students', 'More'])
    expect(dockOwnsSearch()).toBe(false)
  })

  it('a page on the record kit keeps that kit\'s More look in the dock', () => {
    v2('/academics/students/s-1', PRINCIPAL)
    says({ shape: 'record', kind: 'Student', back: { label: 'Students' }, moreLook: 'record', more: [{ label: 'Print report card', onPress: () => {} }] })
    renderDock()
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getByRole('menu', { name: 'More' })).toHaveAttribute('data-look', 'record')
  })

  it('the same list on an iPad keeps the area\'s places beside the pill, and you at the end', () => {
    v2('/academics/students', PRINCIPAL)
    says({ shape: 'list', kind: 'Student', jobs: { 'Admit a student': { onPress: () => {}, icon: Check } } })
    renderDock('ipad')
    expect(names()).toEqual(['Today', 'Academics', 'Admit a student', 'Search', 'Your account, Grace Principal'])
    expect(screen.getByRole('button', { name: 'Admit a student' }).querySelector('svg')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Your account, Grace Principal' })).toHaveAttribute('data-dock-roomy')
  })

  it('a phone pill carries the job\'s glyph only where the page\'s phone button is drawn with one', () => {
    v2('/academics/students', PRINCIPAL)
    says({ shape: 'list', kind: 'Student', jobs: { 'Send 2 receipts': { onPress: () => {}, icon: Check, words: true } } })
    renderDock()
    expect(screen.getByRole('button', { name: 'Send 2 receipts' }).querySelector('svg')).toBeNull()
    expect(screen.getByRole('button', { name: 'Send 2 receipts' })).not.toHaveAttribute('data-dock-raised')
    cleanup()
    place?.release()
    v2('/academics/students', PRINCIPAL)
    says({ shape: 'list', kind: 'Conversation', places: false, back: { label: 'Today' }, jobs: { 'New conversation': { onPress: () => {}, icon: Check, phoneGlyph: true } } })
    renderDock()
    expect(screen.getByRole('button', { name: 'New conversation' }).querySelector('svg')).not.toBeNull()
  })

  it('a record: Back named with where it goes, the page\'s pair with its values, More; Back goes where the page says', () => {
    const take = vi.fn()
    v2('/finance/accounts/inv-1', ACCOUNTANT)
    says({
      shape: 'record',
      kind: 'Invoice',
      values: { amount: '$4,500' },
      back: { label: 'Invoices', href: '/finance/accounts' },
      jobs: { Remind: { onPress: () => {}, style: 'quiet' }, 'Take {amount}': { onPress: take } },
      more: [{ label: 'Print invoice', onPress: () => {} }],
    })
    renderDock()
    expect(names()).toEqual(['Back to Invoices', 'RemindTake $4,500', 'More'])
    const pair = row().querySelector('[data-dock-group]')!
    expect(within(pair as HTMLElement).getByRole('button', { name: 'Take $4,500' })).toHaveAttribute('data-filled')
    expect(within(pair as HTMLElement).getByRole('button', { name: 'Remind' })).not.toHaveAttribute('data-filled')
    fireEvent.click(screen.getByRole('button', { name: 'Take $4,500' }))
    expect(take).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Back to Invoices' }))
    expect(router.navigate).toHaveBeenCalledWith({ href: '/finance/accounts' })
  })

  it('More opens its menu up from the dock: first row focused, arrows move, Escape closes back to More, a row does its job', () => {
    const voids = vi.fn()
    v2('/academics/students/s-1', PRINCIPAL)
    says({
      shape: 'record',
      kind: 'Student',
      back: { label: 'Students' },
      more: [
        { label: 'Print report card', onPress: () => {} },
        { label: 'Leave the school', onPress: voids, destructive: true, divided: true },
      ],
    })
    renderDock()
    expect(row()).toHaveAttribute('data-ends')
    const more = screen.getByRole('button', { name: 'More' })
    fireEvent.click(more)
    const menu = screen.getByRole('menu', { name: 'More' })
    const rows = within(menu).getAllByRole('menuitem')
    expect(rows.map((r) => r.textContent)).toEqual(['Print report card', 'Leave the school'])
    expect(within(menu).getByRole('separator')).toBeInTheDocument()
    expect(rows[1]).toHaveAttribute('data-destructive')
    expect(menu).not.toHaveAttribute('data-look')
    expect(rows[0]).toHaveFocus()
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(rows[1]).toHaveFocus()
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(more).toHaveFocus()
    fireEvent.click(more)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Leave the school' }))
    expect(voids).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it("a record with nothing to offer: Back and Search, ends apart; the shell's Back when the page names none (2.0.2)", () => {
    v2('/academics/students/s-1', PRINCIPAL)
    state.canGoBack = true
    says({ shape: 'record', kind: 'Student' })
    renderDock()
    expect(names()).toEqual(['Back', 'Search'])
    expect(row()).toHaveAttribute('data-ends')
    expect(dockOwnsBack()).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(router.back).toHaveBeenCalledOnce()
  })

  it('Go to Today stands right after Back for VoiceOver and the keyboard, and opens Today (kit skipToday)', () => {
    v2('/academics/students/s-1', PRINCIPAL)
    says({ shape: 'record', kind: 'Student', back: { label: 'Students', href: '/academics/students' } })
    renderDock()
    const skip = screen.getByRole('button', { name: 'Go to Today' })
    expect(skip.previousElementSibling).toBe(screen.getByRole('button', { name: 'Back to Students' }))
    expect(skip).toHaveClass('ef-dk-skip')
    expect(skip).not.toHaveAttribute('data-dock-part')
    fireEvent.click(skip)
    expect(router.navigate).toHaveBeenCalledWith({ to: '/home' })
  })

  it('no Go to Today when Back already goes there, or when it closes', () => {
    v2('/academics/students/s-1', PRINCIPAL)
    says({ shape: 'record', kind: 'Student', back: { label: 'Today', href: '/home' } })
    renderDock()
    expect(screen.queryByRole('button', { name: 'Go to Today' })).toBeNull()
    cleanup()
    place?.release()
    v2('/academics/students/s-1', PRINCIPAL)
    says({ shape: 'record', kind: 'Student', back: { label: 'Close' } })
    renderDock()
    expect(screen.queryByRole('button', { name: 'Go to Today' })).toBeNull()
  })

  it('R-9: the vice principal never gets a money job, whatever the page publishes', () => {
    v2('/finance/payments', VP)
    says({ shape: 'list', kind: 'Payment', jobs: { 'Take payment': { onPress: () => {} } } })
    renderDock()
    expect(screen.queryByRole('button', { name: 'Take payment' })).toBeNull()
    expect(row()).not.toHaveAttribute('data-dock', 'context')
  })

  it('the vice principal keeps the job of a page about themselves (My leave)', () => {
    v2('/people/leave', VP)
    says({ shape: 'list', kind: 'Leave', self: true, jobs: { 'Ask for leave': { onPress: () => {} } } })
    renderDock()
    expect(screen.getByRole('button', { name: 'Ask for leave' })).toBeInTheDocument()
  })

  it('takes the dark look while a box or sheet lies over it, and gives it back', async () => {
    v2('/academics/students', PRINCIPAL)
    renderDock()
    expect(row()).not.toHaveClass('ef-look-dark')
    const scrim = document.body.appendChild(document.createElement('div'))
    scrim.className = 'ef-sheet-scrim'
    await waitFor(() => expect(row()).toHaveClass('ef-look-dark', 'ef-frost'))
    scrim.remove()
    await waitFor(() => expect(row()).not.toHaveClass('ef-look-dark'))
  })

  it('a task, a page that says nothing, or the v2 frame off: the dock as before', () => {
    v2('/academics/students', PRINCIPAL)
    renderDock()
    expect(row()).toHaveAttribute('data-dock', 'module')
    cleanup()
    at('/academics/students', PRINCIPAL)
    says({ shape: 'list', kind: 'Student', jobs: { 'Admit a student': { onPress: () => {} } } })
    renderDock()
    expect(row()).not.toHaveAttribute('data-dock', 'context')
    expect(document.querySelector('[data-dock-edge]')).toBeNull()
  })

  it('the v2 dock stands on the bottom scroll edge (BB-1..BB-3)', () => {
    v2('/home', PRINCIPAL)
    renderDock()
    expect(document.querySelector('[data-dock-edge]')).toHaveAttribute('aria-hidden', 'true')
  })

  describe('a list\'s own search (DK-13, kit finder)', () => {
    const students = (find: Partial<NonNullable<PagePlace['find']>> = {}, place: Partial<PagePlace> = {}): PagePlace => ({
      shape: 'list',
      kind: 'Student',
      jobs: { 'Admit a student': { onPress: () => {} } },
      find: { placeholder: 'Name, ID or parent', value: '', onChange: () => {}, ...find },
      ...place,
    })
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Name, ID or parent' }))
    const field = () => screen.queryByRole('searchbox', { name: 'Name, ID or parent' })
    const card = () => screen.getByRole('status')

    it('the circle opens a field in the dock\'s place, focused; Cancel clears the query and gives the dock back', () => {
      const onChange = vi.fn()
      const onFinding = vi.fn()
      v2('/academics/students', PRINCIPAL)
      says(students({ onChange }))
      render(<Dock device="phone" onFinding={onFinding} />)
      expect(field()).not.toBeInTheDocument()
      open()
      expect(field()).toHaveFocus()
      expect(field()).toHaveAttribute('placeholder', 'Name, ID or parent')
      expect(field()?.closest('[data-search-surface]')).not.toBeNull()
      expect(row()).toHaveAttribute('inert')
      expect(onFinding).toHaveBeenLastCalledWith(true)
      expect(card()).toBeEmptyDOMElement()
      fireEvent.change(field()!, { target: { value: 'Sull' } })
      expect(onChange).toHaveBeenLastCalledWith('Sull')
      fireEvent.click(screen.getByRole('button', { name: 'Cancel search' }))
      expect(onChange).toHaveBeenLastCalledWith('')
      expect(field()).not.toBeInTheDocument()
      expect(row()).not.toHaveAttribute('inert')
      expect(screen.getByRole('button', { name: 'Name, ID or parent' })).toHaveFocus()
      expect(onFinding).toHaveBeenLastCalledWith(false)
    })

    it('a search already in the address opens the field with its words, unfocused; Cancel clears it', () => {
      const onChange = vi.fn()
      v2('/academics/students', PRINCIPAL)
      says(students({ value: 'Sull', matches: 2, onChange }))
      renderDock()
      expect(field()).toHaveValue('Sull')
      expect(field()).not.toHaveFocus()
      expect(card()).toHaveTextContent('2 matches in this list')
      fireEvent.click(screen.getByRole('button', { name: 'Cancel search' }))
      expect(onChange).toHaveBeenLastCalledWith('')
      expect(field()).not.toBeInTheDocument()
    })

    it('says how many match, and offers the whole school with the words typed', () => {
      const handler = vi.fn()
      unregister?.()
      unregister = registerSearch(handler)
      v2('/academics/students', PRINCIPAL)
      says(students({ value: 'Sull', matches: 2 }))
      renderDock()
      open()
      expect(field()).toHaveValue('Sull')
      expect(card()).toHaveTextContent('2 matches in this list')
      act(() => place?.update(students({ value: 'Sull', matches: 1 })))
      expect(card()).toHaveTextContent('1 match in this list')
      fireEvent.click(screen.getByRole('button', { name: 'Search the whole school for “Sull”' }))
      expect(handler).toHaveBeenCalledExactlyOnceWith('Sull')
    })

    it('with no match under a preset, offers the whole list', () => {
      const onPress = vi.fn()
      v2('/academics/students', PRINCIPAL)
      says(students({ value: 'Hendricks', matches: 0, wider: { label: 'Not marked', onPress } }))
      renderDock()
      open()
      expect(card()).toHaveTextContent('Nothing in this list matches “Hendricks”')
      fireEvent.click(screen.getByRole('button', { name: 'Look in the whole list, not only “Not marked”' }))
      expect(onPress).toHaveBeenCalledOnce()
    })

    it('keeps what is typed while the page\'s query catches up, and takes a change from the page', () => {
      v2('/academics/students', PRINCIPAL)
      says(students())
      renderDock()
      open()
      fireEvent.change(field()!, { target: { value: 'S' } })
      fireEvent.change(field()!, { target: { value: 'Su' } })
      act(() => place?.update(students({ value: 'S' })))
      expect(field()).toHaveValue('Su')
      act(() => place?.update(students({ value: 'Su' })))
      act(() => place?.update(students({ value: '' })))
      expect(field()).toHaveValue('')
    })

    it('Escape closes it, a slash stays in the field, and leaving the page closes it', () => {
      const onSlash = vi.fn()
      v2('/academics/students', PRINCIPAL)
      says(students())
      const { rerender } = renderDock()
      open()
      window.addEventListener('keydown', onSlash)
      fireEvent.keyDown(field()!, { key: '/' })
      window.removeEventListener('keydown', onSlash)
      expect(onSlash).not.toHaveBeenCalled()
      fireEvent.keyDown(field()!, { key: 'Escape' })
      expect(field()).not.toBeInTheDocument()
      open()
      state.path = '/academics/classes'
      rerender(
        <>
          <main id="main-content" />
          <Dock device="phone" />
        </>,
      )
      expect(field()).not.toBeInTheDocument()
      expect(row()).not.toHaveAttribute('inert')
    })

    it('a list with no job names the places dock\'s circle for what it finds', () => {
      v2('/academics/classes', PRINCIPAL)
      says({ shape: 'list', kind: 'Section', searchLabel: 'Class or teacher' })
      renderDock()
      expect(row()).toHaveAttribute('data-dock', 'module')
      expect(screen.getByRole('button', { name: 'Class or teacher' })).toHaveAttribute('aria-haspopup', 'dialog')
    })

    it('a list with no job, on the places dock, has it too', () => {
      v2('/academics/classes', PRINCIPAL)
      says(students({}, { jobs: {} }))
      renderDock()
      expect(row()).toHaveAttribute('data-dock', 'module')
      open()
      expect(field()).toHaveFocus()
    })
  })
})

describe('Design 2.0.2: hold Today or Back, and a pushed screen in the v2 frame', () => {
  const PRINCIPAL = { userId: 'u-5', name: 'Grace Principal', displayName: 'Grace Principal', globalRole: 'StandardUser', assignments: { 'school-1': 'Principal' } }
  let unregister: (() => void) | undefined
  let place: DockPlaceHandle | null = null
  const v2 = (path: string, user: Record<string, unknown>) => at(path, user, { v2: true })
  const says = (value: PagePlace) => {
    place = publishDockPlace(value)
  }
  const parts = () => [...row().querySelectorAll<HTMLElement>(':scope > [data-dock-part]')].map((e) => e.getAttribute('aria-label') ?? e.textContent?.trim())
  const holdFor = (el: HTMLElement) => {
    fireEvent.pointerDown(el)
    act(() => {
      vi.advanceTimersByTime(420)
    })
    fireEvent.pointerUp(el)
    fireEvent.click(el)
  }

  beforeEach(() => {
    unregister = registerSearch(() => {})
    resetPageTrail()
  })
  afterEach(() => {
    cleanup()
    place?.release()
    place = null
    unregister?.()
    resetPageTrail()
  })

  for (const device of ['phone', 'ipad'] as const) {
    it(`${device}: a pushed screen with nothing to offer is Back and Search, ends apart, and no bar draws a Back too`, () => {
      v2('/academics/classrooms/cls-1', PRINCIPAL)
      renderDock(device)
      expect(row()).toHaveAttribute('data-dock', 'context')
      expect(row()).toHaveAttribute('data-ends')
      const names = parts()
      expect(names).toHaveLength(2)
      expect(names[0]).toMatch(/^Back to /)
      expect(names[1]).toBe('Search')
      expect(screen.queryByRole('group')).toBeNull()
      expect(dockOwnsBack()).toBe(true)
      expect(screen.getByRole('button', { name: 'Go to Today' })).toBeInTheDocument()
    })
  }

  it("a pushed screen's own buttons follow Back, and Search gives way", () => {
    const take = vi.fn()
    v2('/academics/classrooms/cls-1', PRINCIPAL)
    chrome = publishPhoneChrome({ chrome: 'pushed', title: '5 A', hideTabBar: false, pageBack: { label: 'Classes', onPress: () => {} }, primaryAction: { label: 'Take attendance', onPress: take } })
    renderDock()
    expect(parts()).toEqual(['Back to Classes', 'Take attendance'])
    expect(row()).not.toHaveAttribute('data-ends')
    fireEvent.click(screen.getByRole('button', { name: 'Take attendance' }))
    expect(take).toHaveBeenCalledOnce()
  })

  for (const device of ['phone', 'ipad'] as const) {
    it(`${device}: a page that says it is pushed, with its way back, gets the pushed dock on any route`, () => {
      const change = vi.fn()
      const back = vi.fn()
      v2('/academics/students', PRINCIPAL)
      chrome = publishPhoneChrome({ chrome: 'pushed', title: 'Attendance', hideTabBar: false, pageBack: { label: 'Grade 8 B', onPress: back }, secondaryAction: { label: 'Change attendance', onPress: change } })
      renderDock(device)
      expect(row()).toHaveAttribute('data-dock', 'context')
      expect(screen.queryByRole('group', { name: 'Academics' })).toBeNull()
      expect(parts()).toEqual(['Back to Grade 8 B', 'Change attendance'])
      expect(dockOwnsBack()).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: 'Change attendance' }))
      expect(change).toHaveBeenCalledOnce()
      fireEvent.click(screen.getByRole('button', { name: 'Back to Grade 8 B' }))
      expect(back).toHaveBeenCalledOnce()
    })
  }

  it('a pushed frame without its way back keeps the route\'s dock', () => {
    v2('/academics/students', PRINCIPAL)
    chrome = publishPhoneChrome({ chrome: 'pushed', title: 'Students', hideTabBar: false })
    renderDock()
    expect(screen.getByRole('group', { name: 'Academics' })).toBeInTheDocument()
    expect(dockOwnsBack()).toBe(false)
  })

  it('holding Back opens Go back to: Today, the pages you came through, the page Back opens last', () => {
    vi.useFakeTimers()
    for (const [href, label] of [['/home', 'Today'], ['/people/staff', 'Staff'], ['/academics/students', 'Students']]) {
      visitPage(href, '/home')
      namePage(href, label)
    }
    v2('/academics/students/s-1', PRINCIPAL)
    says({ shape: 'record', kind: 'Student', back: { label: 'Students', href: '/academics/students' } })
    renderDock()
    const back = screen.getByRole('button', { name: 'Back to Students' })
    expect(back).toHaveAccessibleDescription('Press and hold, or press the up arrow, for the pages you came through')
    holdFor(back)
    expect(router.navigate).not.toHaveBeenCalled()
    const card = screen.getByRole('dialog', { name: 'Go back to' })
    expect(within(card).getByRole('heading', { name: 'Go back to' })).toBeInTheDocument()
    expect(within(card).getAllByRole('button').map((b) => b.textContent)).toEqual(['Today', 'Staff', 'Students'])
    expect(within(card).getByRole('button', { name: 'Today' })).toHaveFocus()
    fireEvent.click(within(card).getByRole('button', { name: 'Staff' }))
    expect(router.push).toHaveBeenCalledWith('/people/staff')
    expect(screen.queryByRole('dialog', { name: 'Go back to' })).toBeNull()

    holdFor(back)
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Go back to' })).getByRole('button', { name: 'Students' }))
    expect(router.navigate).toHaveBeenCalledWith({ href: '/academics/students' })
  })

  it('the up arrow on Back opens Go back to; Escape closes it and hands focus back to Back', () => {
    v2('/academics/students/s-1', PRINCIPAL)
    says({ shape: 'record', kind: 'Student', back: { label: 'Students', href: '/academics/students' } })
    renderDock()
    const back = screen.getByRole('button', { name: 'Back to Students' })
    fireEvent.keyDown(back, { key: 'ArrowUp' })
    const card = screen.getByRole('dialog', { name: 'Go back to' })
    expect(within(card).getAllByRole('button').map((b) => b.textContent)).toEqual(['Today', 'Students'])
    fireEvent.keyDown(card, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(back).toHaveFocus()
  })

  it('a Close lead has no Go back to', () => {
    v2('/academics/students/s-1', PRINCIPAL)
    says({ shape: 'record', kind: 'Student', back: { label: 'Close' } })
    renderDock()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Close' }), { key: 'ArrowUp' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it("holding the Today circle opens Go to: the area's places, then Everywhere", () => {
    vi.useFakeTimers()
    v2('/academics/students', PRINCIPAL)
    renderDock()
    const today = screen.getByRole('button', { name: 'Today' })
    expect(today).toHaveAttribute('aria-haspopup', 'dialog')
    holdFor(today)
    expect(router.navigate).not.toHaveBeenCalled()
    const card = screen.getByRole('dialog', { name: 'Go to' })
    expect(within(card).getByRole('heading', { name: 'Everywhere' })).toBeInTheDocument()
    const students = within(card).getByRole('button', { name: 'Students' })
    expect(students).toHaveAttribute('aria-current', 'page')
    expect(within(card).getAllByRole('button', { current: 'page' })).toHaveLength(1)
    expect(within(card).getAllByRole('button').map((b) => b.textContent)).toEqual(['Overview', 'Students', 'Classes', 'Exams', 'Today', 'Academics', 'People', 'Calendar', 'Finance'])
    fireEvent.click(within(card).getByRole('button', { name: 'Calendar' }))
    expect(router.navigate).toHaveBeenCalledWith({ to: expect.stringContaining('calendar') })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('holding Today in your own dock opens one Go to list, where you are ticked', () => {
    vi.useFakeTimers()
    v2('/home', ADMIN)
    renderDock()
    const today = within(screen.getByRole('group', { name: 'Main' })).getByRole('link', { name: 'Today' })
    expect(today).toHaveAccessibleDescription('Press and hold to go to any area')
    holdFor(today)
    expect(router.go).not.toHaveBeenCalled()
    const card = screen.getByRole('dialog', { name: 'Go to' })
    expect(within(card).queryByRole('heading', { name: 'Everywhere' })).toBeNull()
    const rows = within(card).getAllByRole('button').map((b) => b.textContent)
    // The role's dock and more places (places/nav.json) and Calendar (DK-16), never Settings or Messages.
    expect(rows).toEqual(['Today', 'Academics', 'People', 'Finance', 'Calendar'])
    expect(within(card).getByRole('button', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
    fireEvent.click(card.parentElement!.querySelector('[data-go-scrim]')!)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(today).toHaveFocus()
  })
})
