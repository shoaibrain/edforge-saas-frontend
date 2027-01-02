/**
 * The shell honours the chrome a page declares (#717 plan §1.3, constraint
 * C1): a root page gets the large title alone (#759), under the one clear
 * top bar (FS-7); a pushed page draws its own bar and the shell's goes; a page
 * with a bottom bar hides the dock. A page that declares nothing keeps
 * today's header. No title opens a section menu: the dock carries the
 * module's places (SH-4). A phone on its side gets the same chrome.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../test-utils/phone'
import { act, render, screen, within } from '@testing-library/react'
import { useEffect, type ReactNode } from 'react'
import { GalleryVerticalEnd } from 'lucide-react'
import { initI18n } from '@edforge/i18n'
import { MobilePageFrame, useTaskDone, useTaskFrame } from '@edforge/ui'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'

const layout = vi.hoisted(() => ({ current: 'phone' as 'phone' | 'desktop' | 'tablet' }))
const route = vi.hoisted(() => ({ path: '/finance' }))

// Search has its own tests (search/__tests__); the layout only needs it out of the way.
vi.mock('../../search/GlobalSearch', () => ({ GlobalSearch: () => null }))
vi.mock('@tanstack/react-router', () => ({
  // As the router does: any link to the current URL comes back marked as the page.
  useLinkProps: ({ to }: { to: string }) => ({ href: to, ...(to === route.path ? { 'aria-current': 'page', 'data-status': 'active', className: 'active' } : {}) }),
  useNavigate: () => () => undefined,
  useRouter: () => ({ history: { back: () => undefined } }),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: route.path, search: {} } }),
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<object>()), useBreakpoint: () => layout.current }))
vi.mock('../../../hooks/useFocusManagement', () => ({ useRouteFocus: () => undefined, useRouteAnnouncement: () => undefined }))
vi.mock('../../../hooks/useSidebarModule', () => ({
  useSidebarModule: () => ({
    moduleId: 'finance',
    isSubModule: true,
    config: { title: 'Finance', groups: [{ id: 'main', items: [{ id: 'finance-home', label: 'Overview', icon: GalleryVerticalEnd, href: '/finance' }] }] },
  }),
  useActiveNavItem: () => 'finance-home',
  usePathname: () => '/finance',
}))
vi.mock('../../../hooks/useSecureNavItems', () => ({ useSecureNavGroups: (groups: unknown) => groups }))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ isSchoolTransitioning: false }),
}))
vi.mock('../../../lib/app-modules', () => ({ preloadAppModules: () => undefined, shouldPreloadOnIdle: () => false }))
vi.mock('../AppStartLoader', () => ({ endAppStart: () => undefined }))
vi.mock('../SchoolTransitionOverlay', () => ({ SchoolTransitionOverlay: () => null }))
vi.mock('../Sidebar', () => ({ Sidebar: () => null }))
vi.mock('../IconRail', () => ({ IconRail: () => null }))
vi.mock('../Breadcrumbs', () => ({ Breadcrumbs: () => null }))
vi.mock('../Dock', () => ({
  Dock: ({ device }: { device: string }) => <nav aria-label="Main" data-device={device} />,
  useSearchAvailable: () => false,
  usePushedBack: () => undefined,
}))
vi.mock('../SchoolSwitcher', () => ({ SchoolSwitcher: () => null, SchoolChoiceList: () => null }))
vi.mock('../AccountSheet', () => ({ AccountAvatarButton: () => <button type="button">Your account</button>, AccountSheet: () => null }))
vi.mock('../AccountMenu', () => ({ AccountMenu: () => null }))
const touch = vi.hoisted(() => ({ wide: false }))
vi.mock('../../../hooks/useTouchWide', () => ({ useTouchWide: () => touch.wide }))
vi.mock('../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => undefined }))
vi.mock('../../../hooks/useSchoolChoices', () => ({ useSchoolChoices: () => ({ schools: [], activeSchool: null, activeSchoolId: null, isTenantAdmin: false }) }))

import { AppShell } from '../AppShell'
import { shellScroll } from '@edforge/ui'

function scrollMain(main: HTMLElement, top: number) {
  act(() => {
    main.scrollTop = top
    main.dispatchEvent(new Event('scroll'))
    shellScroll.flush()
  })
}

const tabBar = () => screen.queryByRole('navigation', { name: 'Main' })
/** Portrait has no top bar: the shell's header is the first thing in the scrolling page. */
const pageTop = () => screen.getByRole('main').querySelector('header') as HTMLElement

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  setPhone()
  layout.current = 'phone'
  touch.wide = false
  route.path = '/finance'
})

afterEach(() => {
  vi.restoreAllMocks()
  resetViewport()
})

describe('AppShell phone chrome', () => {
  it('in portrait a page that declares nothing gets its section’s name at the top of the page, no menu, no fixed bar and no avatar (SH-4)', () => {
    render(
      <AppShell>
        <MobilePageFrame title="Payments">
          <p>list</p>
        </MobilePageFrame>
      </AppShell>,
    )
    const header = pageTop()
    expect(document.querySelectorAll('header')).toHaveLength(1)
    expect(within(header).getByText('Overview')).toBeInTheDocument()
    expect(within(header).queryByRole('button')).not.toBeInTheDocument()
    expect(header.closest('[data-top-bar]')).toBeNull()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(tabBar()).toBeInTheDocument()
    // The floating dock never covers the end of the page.
    expect(screen.getByRole('main')).toHaveClass('pb-32')
  })

  it('a root page gets its title as the h1 at the top of the page, alone: no trailing action, caption or avatar (#759)', () => {
    render(
      <AppShell>
        <MobilePageFrame chrome="root" title="Finance" trailing={<button type="button">Take a payment</button>}>
          <p>overview</p>
        </MobilePageFrame>
      </AppShell>,
    )
    const header = pageTop()
    expect(document.querySelectorAll('header')).toHaveLength(1)
    expect(within(header).getByRole('heading', { level: 1, name: 'Finance' })).toBeInTheDocument()
    // Upright the title is words alone: no chevron, no section sheet (SH-4).
    expect(within(header).queryByRole('button', { name: /sections/ })).not.toBeInTheDocument()
    expect(header.querySelector('svg')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Take a payment' })).not.toBeInTheDocument()
    expect(within(header).queryByRole('button', { name: 'Your account' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(tabBar()).toBeInTheDocument()
  })

  it('on its side a root page gets the same chrome as upright: the title alone and the phone dock', () => {
    setLandscapePhone()
    render(
      <AppShell>
        <MobilePageFrame chrome="root" title="Finance" trailing={<button type="button">Take a payment</button>}>
          <p>overview</p>
        </MobilePageFrame>
      </AppShell>,
    )
    const header = pageTop()
    expect(within(header).getByRole('heading', { level: 1, name: 'Finance' })).toBeInTheDocument()
    expect(within(header).queryByRole('button', { name: /sections/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Take a payment' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(1)
    expect(tabBar()).toHaveAttribute('data-device', 'phone')
  })

  it('a root page’s title is the large display title and the clear top bar shows it once the title is under it (D3, R-45)', () => {
    render(
      <AppShell>
        <MobilePageFrame chrome="root" title="Finance">
          <p>overview</p>
        </MobilePageFrame>
      </AppShell>,
    )
    expect(within(pageTop()).getByRole('heading', { level: 1, name: 'Finance' })).toHaveClass('ef-ltitle')
    const main = screen.getByRole('main')
    const bars = main.querySelectorAll('[data-top-bar]')
    expect(bars).toHaveLength(1)
    const bar = bars[0] as HTMLElement
    expect(bar.compareDocumentPosition(pageTop()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(bar).toHaveAttribute('data-titled', 'false')
    expect(bar).toHaveClass('ef-bar')
    expect(bar.className).not.toMatch(/ef-glass/)
    // jsdom lays nothing out, so the title has no measurable bottom: the bar takes it past 30.
    scrollMain(main, 30)
    expect(bar).toHaveAttribute('data-titled', 'false')
    scrollMain(main, 31)
    expect(bar).toHaveAttribute('data-titled', 'true')
    expect(bar.className).not.toMatch(/ef-glass/)
    expect(bar.style.getPropertyValue('--edge')).toBe('1.000')
    expect(within(bar).getByText('Finance')).toHaveClass('opacity-100')
  })

  it('one scroll listener on the pane drives the bar, whatever the page renders (FS-5)', () => {
    const scrolls: unknown[] = []
    const real = HTMLElement.prototype.addEventListener
    vi.spyOn(HTMLElement.prototype, 'addEventListener').mockImplementation(function (this: HTMLElement, type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) {
      if (type === 'scroll' && this.id === 'main-content') scrolls.push(opts)
      return real.call(this, type, fn, opts)
    })
    render(
      <AppShell>
        <MobilePageFrame chrome="root" title="Students" accessory={<input aria-label="Search students" />}>
          <p>list</p>
        </MobilePageFrame>
      </AppShell>,
    )
    expect(scrolls).toEqual([{ passive: true }])
    const main = screen.getByRole('main')
    scrollMain(main, 120)
    const bar = main.querySelector('[data-top-bar]') as HTMLElement
    expect(bar).toHaveAttribute('data-titled', 'true')
    // The toolbar has no fill of its own: stuck under the bar, the scroll owner joins it to the bar's glass.
    expect((main.querySelector('[data-accessory]') as HTMLElement).className).not.toMatch(/\bbg-|ef-glass/)
  })

  it('a pushed page draws its own bar: the shell header goes, the tab bar stays', () => {
    render(
      <AppShell>
        <MobilePageFrame chrome="pushed" title="Payments" back={{ label: 'Finance', href: '/finance' }}>
          <p>list</p>
        </MobilePageFrame>
      </AppShell>,
    )
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Finance' })).toHaveAttribute('href', '/finance')
    expect(tabBar()).toBeInTheDocument()
  })

  it('a page with a bottom bar hides the tab bar', () => {
    render(
      <AppShell>
        <MobilePageFrame chrome="pushed" title="Take attendance" back={{ label: 'Class 5 A', href: '/c' }} bottomBar={<div>save</div>}>
          <p>roll</p>
        </MobilePageFrame>
      </AppShell>,
    )
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(tabBar()).not.toBeInTheDocument()
    expect(screen.getByRole('main')).not.toHaveClass('pb-32')
  })

  it('on its side a pushed page draws its own bar, with the phone dock and no shell header', () => {
    setLandscapePhone()
    render(
      <AppShell>
        <MobilePageFrame chrome="pushed" title="Payments" back={{ label: 'Finance', href: '/finance' }}>
          <p>list</p>
        </MobilePageFrame>
      </AppShell>,
    )
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Finance' })).toHaveAttribute('href', '/finance')
    expect(tabBar()).toHaveAttribute('data-device', 'phone')
  })
})

describe('AppShell task screens (FS-8)', () => {
  function Admitted() {
    useTaskDone('Admit a student', { label: 'Students', href: '/academics/students' })
    return <p>admitted</p>
  }

  it('a task route draws the task bar and no dock', () => {
    route.path = '/academics/students/new'
    render(
      <AppShell>
        <p>form</p>
      </AppShell>,
    )
    expect(document.querySelector('[data-task-bar]')).not.toBeNull()
    expect(tabBar()).not.toBeInTheDocument()
  })

  it('once its page says the last step is done, it is a pushed screen: the way back, the task’s name, no dock', () => {
    route.path = '/academics/students/new'
    render(
      <AppShell>
        <Admitted />
      </AppShell>,
    )
    expect(screen.getByText('admitted')).toBeInTheDocument()
    expect(document.querySelector('[data-task-bar]')).toBeNull()
    expect(tabBar()).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Students' })).toHaveAttribute('href', '/academics/students')
    expect(screen.getByRole('heading', { level: 1, name: 'Admit a student' })).toBeInTheDocument()
  })
})

describe('AppShell v2 task (DK-16)', () => {
  function BillStudents() {
    useDockPlace({ shape: 'task', kind: 'Invoice' })
    const shown = useTaskFrame({ title: 'Bill students' })
    return <p>{shown ? 'steps under the bar' : 'own title'}</p>
  }

  it.each([
    ['phone', 'h-13'],
    ['tablet in the hand', 'h-14'],
  ] as const)('on a %s, a page that says it is a task gets the title alone and no dock, on any route', (_, height) => {
    route.path = '/dev/golden/task'
    if (height === 'h-14') {
      layout.current = 'tablet'
      touch.wide = true
    }
    render(
      <AppShell>
        <BillStudents />
      </AppShell>,
    )
    const bar = document.querySelector('[data-task-title-bar]') as HTMLElement
    expect(bar).not.toBeNull()
    expect(bar).toHaveClass(height)
    expect(within(bar).getByRole('heading', { level: 1, name: 'Bill students' })).toBeInTheDocument()
    expect(within(bar).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('steps under the bar')).toBeInTheDocument()
    expect(tabBar()).not.toBeInTheDocument()
  })

  function AddStaff() {
    useDockPlace({ shape: 'task', kind: 'Staff', titleBar: 'glass' })
    useTaskFrame({ title: 'Add staff' })
    return <p>steps</p>
  }

  it.each(['phone', 'tablet in the hand'] as const)('on a %s, a task that asks for the frosted bar gets it at 52px', (device) => {
    route.path = '/dev/golden/task'
    if (device !== 'phone') {
      layout.current = 'tablet'
      touch.wide = true
    }
    render(
      <AppShell>
        <AddStaff />
      </AppShell>,
    )
    const bar = document.querySelector('[data-task-title-bar]') as HTMLElement
    expect(bar).toHaveClass('ef-glass', 'h-[calc(52px+var(--safe-top,0px))]')
    expect(bar).not.toHaveClass('ef-bar')
    expect(within(bar).getByRole('heading', { level: 1, name: 'Add staff' })).toBeInTheDocument()
  })

  function WriteNotice() {
    useFramePage()
    useDockPlace({ shape: 'task', kind: 'Notice and form' })
    useTaskFrame({ title: 'New notice' })
    return (
      <div data-page-head="">
        <h1>New notice</h1>
      </div>
    )
  }

  it.each([
    ['phone', 'h-[var(--safe-top,0px)]'],
    ['tablet in the hand', 'h-14'],
  ] as const)('on a %s, a task page that draws its own head is named once', async (device, height) => {
    route.path = '/dev/golden/task'
    if (device !== 'phone') {
      layout.current = 'tablet'
      touch.wide = true
    }
    render(
      <AppShell>
        <WriteNotice />
      </AppShell>,
    )
    const bar = document.querySelector('[data-task-title-bar]') as HTMLElement
    expect(bar).toHaveClass(height)
    expect(within(bar).queryByRole('heading')).not.toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    await act(async () => {})
  })

  it('on a tablet in the hand, a head with no way back takes 16px, not the whole row', async () => {
    route.path = '/dev/golden/task'
    layout.current = 'tablet'
    touch.wide = true
    function NightAttendance() {
      useFramePage()
      useDockPlace({ shape: 'task', kind: 'Residence' })
      return (
        <div data-page-head="flush">
          <h1>Tonight’s attendance</h1>
        </div>
      )
    }
    render(
      <AppShell>
        <NightAttendance />
      </AppShell>,
    )
    const bar = document.querySelector('[data-task-title-bar]') as HTMLElement
    expect(bar).toHaveClass('h-14', '-mb-10', 'pointer-events-none')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    await act(async () => {})
  })

  function SavedRoll() {
    useFramePage()
    useEffect(() => {
      const handle = publishPhoneChrome({ chrome: 'pushed', title: 'Grade 8 B attendance', pageBack: { label: 'Grade 8 B', onPress: () => undefined } })
      return () => handle.release()
    }, [])
    return <p>saved</p>
  }

  it('a v2 page that says it is pushed, with its way back, has no task bar on a task route', () => {
    route.path = '/academics/classrooms/sec-8b/attendance'
    render(
      <AppShell>
        <SavedRoll />
      </AppShell>,
    )
    expect(document.querySelector('[data-task-bar]')).toBeNull()
    expect(document.querySelector('[data-task-cancel]')).toBeNull()
  })

  it('an old task route keeps its Cancel bar', () => {
    route.path = '/academics/students/new'
    render(
      <AppShell>
        <p>form</p>
      </AppShell>,
    )
    expect(document.querySelector('[data-task-title-bar]')).toBeNull()
    expect(document.querySelector('[data-task-cancel]')).not.toBeNull()
  })

  it('once the task page leaves, the frame and the dock come back', () => {
    route.path = '/dev/golden/task'
    const { rerender } = render(
      <AppShell>
        <BillStudents />
      </AppShell>,
    )
    expect(tabBar()).not.toBeInTheDocument()
    rerender(
      <AppShell>
        <p>list</p>
      </AppShell>,
    )
    expect(document.querySelector('[data-task-bar]')).toBeNull()
    expect(tabBar()).toBeInTheDocument()
  })
})

describe('AppShell v2 page margins (kit .page)', () => {
  function V2Page({ wide = false, task = false }: { wide?: boolean; task?: boolean }) {
    useFramePage({ wide })
    useDockPlace(task ? { shape: 'task', kind: 'Invoice' } : null)
    return <p>content</p>
  }
  const pageOf = () => screen.getByText('content').parentElement as HTMLElement

  it.each([
    ['phone', 'phone', false, ['px-4', 'pb-30']],
    ['tablet in the hand', 'tablet', true, ['px-6', 'pb-30']],
    ['desktop', 'desktop', false, ['px-8', 'pb-12']],
  ] as const)('on a %s, the frame draws the kit page margins around a v2 page, at most the content width', async (_, at, inHand, classes) => {
    route.path = '/dev/golden/overview'
    layout.current = at
    touch.wide = inHand
    render(
      <AppShell>
        <V2Page />
      </AppShell>,
    )
    const page = pageOf()
    expect(page).toHaveAttribute('data-frame-page', '')
    expect(page).toHaveClass('mx-auto', 'max-w-[var(--content-max)]', ...classes)
    // The page's own foot room is the dock's room; main adds none on top.
    expect(screen.getByRole('main')).not.toHaveClass('pb-32')
    expect(screen.getByRole('main')).not.toHaveClass('pb-30')
    await act(async () => {})
  })

  it('a wide v2 page has no max width', () => {
    route.path = '/dev/golden/overview'
    render(
      <AppShell>
        <V2Page wide />
      </AppShell>,
    )
    expect(pageOf()).toHaveAttribute('data-frame-page', 'wide')
    expect(pageOf()).not.toHaveClass('max-w-[var(--content-max)]')
  })

  it('a v2 task on a phone, with no dock, keeps 110px at the foot', () => {
    route.path = '/dev/golden/task'
    render(
      <AppShell>
        <V2Page task />
      </AppShell>,
    )
    expect(pageOf()).toHaveClass('px-4', 'pb-27.5')
    expect(tabBar()).not.toBeInTheDocument()
  })

  it('a v1 page gets no frame margins and keeps the room main leaves for the dock', () => {
    route.path = '/finance'
    render(
      <AppShell>
        <p>content</p>
      </AppShell>,
    )
    expect(document.querySelector('[data-frame-page]')).toBeNull()
    expect(screen.getByRole('main')).toHaveClass('pb-32')
  })

  it('the margins go with the v2 page', () => {
    route.path = '/dev/golden/overview'
    const { rerender } = render(
      <AppShell>
        <V2Page />
      </AppShell>,
    )
    expect(document.querySelector('[data-frame-page]')).not.toBeNull()
    rerender(
      <AppShell>
        <p>content</p>
      </AppShell>,
    )
    expect(document.querySelector('[data-frame-page]')).toBeNull()
  })
})

describe('AppShell offline notice (S13-09)', () => {
  it('a tablet or desktop page says once, in the shell, when the browser is offline', () => {
    layout.current = 'desktop'
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    render(
      <AppShell>
        <p>page</p>
      </AppShell>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('No internet. Some things won\'t load or save until you are back online.')
    online.mockRestore()
  })

  it('a task says it itself, in its own frame words, so the shell stays quiet', () => {
    layout.current = 'desktop'
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    function Task() {
      useDockPlace({ shape: 'task', kind: 'Invoice' })
      return <p>task</p>
    }
    render(
      <AppShell>
        <Task />
      </AppShell>,
    )
    expect(screen.queryByText(/No internet/)).not.toBeInTheDocument()
    online.mockRestore()
  })

  it.each([
    ['the offline line', <p key="line" role="status" className="ef-fresh offline-line">As of 9:40 AM · offline</p>],
    ['a banner marked as its offline notice', <p key="banner" role="status" data-page-offline="">As of 9:40 AM · offline</p>],
  ])('a page that draws %s is the one notice (design 2.0.2)', (_what, own) => {
    layout.current = 'desktop'
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    render(<AppShell>{own}</AppShell>)
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('As of 9:40 AM · offline')
  })
})
