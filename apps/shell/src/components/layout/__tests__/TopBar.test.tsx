/**
 * The one top bar (FS-7), ported from the phone header and the wide header
 * tests. Upright, a root screen has a clear 52px bar and the large title in
 * the display face below it; with several schools the school's name under the
 * title opens the school list (kit `schoolLine`). The bar draws no avatar:
 * you are on Today and in the dock (kit `phoneBar`). On its side, the 44px bar keeps the school as
 * Today's title, named "Today, {name}". Wide, the bar carries the trail, the
 * sidebar toggle (desktop only) and, once a surface registers, search.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within, cleanup, act } from '@testing-library/react'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import type { School } from '@edforge/types'
import { HeadControls, PageSchoolLine } from '@edforge/ui'
import { registerSearch } from '@edforge/config/search-channel'
import { publishPageActions, type PageActionsHandle } from '@edforge/config/phone-chrome'
import { publishDockPlace, setDockOwnsBack, useFramePage } from '@edforge/config/dock-place'
import { schoolRow } from '@/test/personas'
import type * as PhonePersonaModule from '../../../lib/phone-persona'
import type * as UiModule from '@edforge/ui'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../test-utils/phone'

const navigate = vi.hoisted(() => vi.fn())
const openAccountSheet = vi.hoisted(() => vi.fn())
const state = vi.hoisted(() => ({
  pathname: '/home',
  schools: [] as School[],
  activeSchoolId: 'school-sm',
  isTenantAdmin: false,
  persona: 'principal' as string,
  titled: false,
  canGoBack: false,
  v2: false,
  globalRole: undefined as string | undefined,
}))
const historyBack = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useRouter: () => ({ history: { canGoBack: () => state.canGoBack, back: historyBack } }),
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => unknown }) => select({ location: { pathname: state.pathname } }),
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@edforge/config/account-sheet', () => ({ openAccountSheet, returnToAccount: () => false }))
// The shell's scroll owner decides when the title is under the bar; these tests set it.
vi.mock('@edforge/ui', async (importOriginal) => {
  const ui = await importOriginal<typeof UiModule>()
  return {
    ...ui,
    useShellScroll: <T,>(select: (s: { titled: boolean; barLook: string; barFrost: boolean }) => T) => select({ titled: state.titled, barLook: '', barFrost: false }),
  }
})
vi.mock('../../../hooks/useSidebarModule', () => ({
  useSidebarModule: () =>
    state.pathname.startsWith('/people')
      ? { moduleId: 'people', isSubModule: true, config: { title: 'People', groups: [{ items: [{ id: 'staff', label: 'Staff' }] }] } }
      : { moduleId: state.pathname.startsWith('/academics') ? 'academics' : 'home', isSubModule: false, config: { title: 'Home', groups: [] } },
  useActiveNavItem: () => null,
  usePathname: () => state.pathname,
}))
vi.mock('../../../hooks/useSecureNavItems', () => ({ useSecureNavGroups: (groups: unknown) => groups }))
vi.mock('../../../hooks/useSchoolChoices', () => ({
  useSchoolChoices: () => ({
    schools: state.schools,
    activeSchool: state.schools.find((s) => s.id === state.activeSchoolId),
    activeSchoolId: state.activeSchoolId,
    isTenantAdmin: state.isTenantAdmin,
  }),
}))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: { name: 'Ada Park', displayName: 'Ada Park', globalRole: state.globalRole, assignments: {} } }),
}))
vi.mock('../../../config/nav-v2', async (actual) => ({ ...(await actual<object>()), v2FrameOn: () => state.v2 }))
vi.mock('../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => undefined }))
vi.mock('../../../lib/phone-persona', async (importOriginal) => ({
  ...(await importOriginal<typeof PhonePersonaModule>()),
  phonePersona: () => state.persona,
}))
vi.mock('../SchoolSwitcher', () => ({ SchoolChoiceList: () => <p>school list</p>, SchoolMenuPanel: ({ label }: { label: string }) => <p>{label}</p> }))
vi.mock('../AccountSheet', () => ({ AccountAvatarButton: () => <button type="button">Your account</button>, AccountSheet: () => null }))
vi.mock('../Breadcrumbs', () => ({ Breadcrumbs: () => <nav aria-label="Breadcrumb navigation" /> }))

import { SchoolLine } from '../SchoolLine'
import { TopBar } from '../TopBar'

const LONG = 'Shree Annapurna Valley Secondary English Boarding School'

const show = () => render(<TopBar kind="phone" chrome={null} />)
const banner = () => screen.getByRole('banner')

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  setPhone()
  vi.clearAllMocks()
  state.pathname = '/home'
  state.schools = [schoolRow('scoggins')]
  state.activeSchoolId = 'school-sm'
  state.isTenantAdmin = false
  state.persona = 'principal'
  state.titled = false
})

const published: PageActionsHandle[] = []
afterEach(() => {
  cleanup()
  published.splice(0).forEach((h) => h.release())
  resetViewport()
})

const admit = vi.fn()
const select = vi.fn()
const publishActions = (ipadAtRest?: boolean) =>
  published.push(
    publishPageActions({
      actions: [
        { label: 'Select students', short: 'Select', onPress: select },
        { label: 'Admit a student', short: 'Admit', kind: 'filled', onPress: admit },
      ],
      ipadAtRest,
    }),
  )

describe('Today: a root screen titled "Today" (SH-2, FS-7)', () => {
  it('the h1 is the word Today alone, in the display face, under a clear 52px bar with no buttons', () => {
    const { container } = show()
    const h1 = within(banner()).getByRole('heading', { level: 1, name: 'Today' })
    expect(h1).toHaveClass('ef-ltitle')
    expect(banner()).toHaveTextContent(/^Today$/)
    expect(within(banner()).queryByRole('button')).not.toBeInTheDocument()
    const bar = container.querySelector('[data-top-bar]')
    expect(bar).toHaveClass('h-[calc(var(--safe-top)+52px)]')
    expect(bar?.querySelector('button')).toBeNull()
  })

  it('a root screen that draws its own large title gets the bar alone', () => {
    const { container } = render(<TopBar kind="phone" chrome={{ chrome: 'root', title: 'Payments', ownTitle: true, hideTabBar: false }} />)
    expect(container.querySelector('[data-top-bar]')).not.toBeNull()
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  })

  it('with two or more schools the school under the title opens the school list', () => {
    state.schools = [schoolRow('scoggins'), schoolRow('himalayan')]
    show()
    expect(within(banner()).getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    fireEvent.click(within(banner()).getByRole('button', { name: 'Scoggins Middle School' }))
    expect(screen.getByRole('dialog', { name: 'Switch school' })).toHaveTextContent('2 schools')
  })

  it('reads the same once the page publishes its root chrome', () => {
    render(<TopBar kind="phone" chrome={{ chrome: 'root', title: 'Today', hideTabBar: false }} />)
    expect(within(banner()).getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
  })

  it('other pages keep their own header', () => {
    state.pathname = '/settings/security'
    show()
    expect(screen.queryByRole('heading', { name: /^Today/ })).not.toBeInTheDocument()
  })

  it('a record page on the phone has no words over it: it names itself and the dock goes back', () => {
    state.pathname = '/people/staff/s03'
    const { container } = show()
    const section = container.textContent
    expect(section).not.toBe('')
    let handle!: ReturnType<typeof publishDockPlace>
    act(() => {
      handle = publishDockPlace({ shape: 'record', kind: 'Staff' })
    })
    expect(container.textContent).toBe('')
    expect(container.querySelector('[data-glass-bar]')).not.toBeNull()
    act(() => handle.release())
    expect(container.textContent).toBe(section)
  })

  const pushed = { chrome: 'pushed', title: 'Class 7 B', hideTabBar: false } as const

  it('a pushed page that draws only a head gets the glass, clear until its name is under it (kit .pbar)', () => {
    const { container } = render(<TopBar kind="phone" chrome={pushed} />)
    const bar = container.querySelector('[data-glass-bar]')!
    expect(bar).toHaveAttribute('data-titled', 'false')
    expect(bar.querySelector('button, a')).toBeNull()
    cleanup()
    state.titled = true
    render(
      <main id="main-content">
        <TopBar kind="phone" chrome={pushed} />
        <h1>Winter term exams</h1>
      </main>,
    )
    expect(document.querySelector('[data-glass-bar] [data-bar-title]')).toHaveTextContent('Winter term exams')
    state.titled = false
  })

  it('a page with a bar of its own keeps only that one', () => {
    render(
      <main id="main-content">
        <TopBar kind="phone" chrome={pushed} />
        <div data-top-bar="" />
      </main>,
    )
    expect(document.querySelector('[data-glass-bar]')).toBeNull()
  })

  it('a page drawn as designed has no section word over it, only the glass', () => {
    state.pathname = '/people/transport/drive'
    function Page() {
      useFramePage()
      return <TopBar kind="phone" chrome={null} />
    }
    const { container } = render(<Page />)
    expect(container.textContent).toBe('')
    expect(container.querySelector('[data-glass-bar]')).not.toBeNull()
  })

  it('inside a module the bar draws no avatar either: you are on Today and in the dock (kit phoneBar)', () => {
    state.pathname = '/finance'
    render(<TopBar kind="phone" chrome={{ chrome: 'root', title: 'Finance', hideTabBar: false }} />)
    expect(screen.queryByRole('button', { name: /Your account/ })).not.toBeInTheDocument()
  })

  it('on Today, or for a persona with no module level, the bar has no avatar', () => {
    show()
    expect(screen.queryByRole('button', { name: /Your account/ })).not.toBeInTheDocument()
    state.persona = 'teacher'
    state.pathname = '/academics/classrooms'
    render(<TopBar kind="phone" chrome={{ chrome: 'root', title: 'Classes', hideTabBar: false }} />)
    expect(screen.queryByRole('button', { name: /Your account/ })).not.toBeInTheDocument()
  })
})

describe('a phone on its side gets the same top bar (kit: one phone chrome)', () => {
  beforeEach(() => setLandscapePhone())

  it('Today is the word Today alone, in the display face, with no buttons and no tabs', () => {
    state.schools = [schoolRow('scoggins', { name: LONG })]
    show()
    const h1 = within(banner()).getByRole('heading', { level: 1, name: 'Today' })
    expect(h1).toHaveClass('ef-ltitle')
    expect(within(banner()).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })

  it('a root page keeps its large wrapping title', () => {
    state.pathname = '/finance'
    render(<TopBar kind="phone" chrome={{ chrome: 'root', title: 'Finance', hideTabBar: false }} />)
    const h1 = within(banner()).getByRole('heading', { level: 1, name: 'Finance' })
    expect(h1).toHaveClass('ef-ltitle')
    expect(h1).not.toHaveClass('truncate')
  })
})

describe('the wide bar (Round 4 C-01, C-10, FS-7)', () => {
  it('shows the trail, never a greeting, and no search until a surface registers', () => {
    render(<TopBar kind="wide" chrome={null} />)
    expect(screen.getByRole('navigation', { name: 'Breadcrumb navigation' })).toBeInTheDocument()
    expect(screen.queryByText(/^Good (morning|afternoon|evening)/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Search/ })).not.toBeInTheDocument()
  })

  it('the sidebar toggle names the action and its state, and calls back on press', () => {
    const onToggle = vi.fn()
    const { rerender } = render(<TopBar kind="wide" chrome={null} sidebar={{ collapsed: false, onToggle }} />)
    const button = screen.getByRole('button', { name: 'Hide sidebar' })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(button).toHaveAttribute('aria-keyshortcuts', 'Meta+Backslash Control+Backslash')
    fireEvent.click(button)
    expect(onToggle).toHaveBeenCalledTimes(1)
    rerender(<TopBar kind="wide" chrome={null} sidebar={{ collapsed: true, onToggle }} />)
    expect(screen.getByRole('button', { name: 'Show sidebar' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('a tablet with a pointer has no toggle', () => {
    render(<TopBar kind="wide" chrome={null} />)
    expect(screen.queryByRole('button', { name: /sidebar/i })).not.toBeInTheDocument()
  })

  it('a task page that draws its own way back has no trail: the sidebar toggle and search only (kit topbar, Bill students)', async () => {
    const main = document.body.appendChild(document.createElement('main'))
    main.id = 'main-content'
    main.innerHTML = '<div data-page-head=""><button type="button">Accounts</button><h1>Bill students</h1></div>'
    const task = publishDockPlace({ shape: 'task', kind: 'bill-students' })
    const unregister = registerSearch(vi.fn())
    const { rerender } = render(<TopBar kind="wide" chrome={null} sidebar={{ collapsed: false, onToggle: vi.fn() }} />)
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb navigation' })).not.toBeInTheDocument()
    expect(document.querySelector('[data-crumb]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Hide sidebar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Search for a name: student, parent, teacher, class or invoice' })).toBeInTheDocument()
    act(() => task.release())
    rerender(<TopBar kind="wide" chrome={null} sidebar={{ collapsed: false, onToggle: vi.fn() }} />)
    expect(screen.getByRole('navigation', { name: 'Breadcrumb navigation' })).toBeInTheDocument()
    act(() => unregister())
    main.remove()
  })

  it('a task page with no way back of its own keeps its trail (Take attendance)', () => {
    const main = document.body.appendChild(document.createElement('main'))
    main.id = 'main-content'
    main.innerHTML = '<div data-page-head=""><div><h1>Grade 8 B attendance</h1></div></div>'
    const task = publishDockPlace({ shape: 'task', kind: 'Section' })
    render(<TopBar kind="wide" chrome={null} />)
    expect(screen.getByRole('navigation', { name: 'Breadcrumb navigation' })).toBeInTheDocument()
    act(() => task.release())
    main.remove()
  })

  it('a list or record page keeps its trail', () => {
    const list = publishDockPlace({ shape: 'list', kind: 'students' })
    render(<TopBar kind="wide" chrome={null} />)
    expect(screen.getByRole('navigation', { name: 'Breadcrumb navigation' })).toBeInTheDocument()
    act(() => list.release())
  })

  it('once a search surface registers, the field opens it', () => {
    const handler = vi.fn()
    const unregister = registerSearch(handler)
    render(<TopBar kind="wide" chrome={null} />)
    const field = screen.getByRole('button', { name: 'Search for a name: student, parent, teacher, class or invoice' })
    fireEvent.click(field)
    expect(handler).toHaveBeenCalledTimes(1)
    act(() => unregister())
  })
})

describe('the iPad head (FS-7)', () => {
  it('holds the page title faded at rest and shows it once the heading scrolls under (kit ipadHead .iinl)', () => {
    const main = document.createElement('main')
    main.id = 'main-content'
    main.innerHTML = '<h1>Students</h1>'
    document.body.append(main)
    const { container, rerender } = render(<TopBar kind="ipad" chrome={null} />)
    const title = container.querySelector('[data-top-bar="ipad"] b') as HTMLElement
    expect(title).toHaveTextContent('Students')
    expect(title.parentElement).toHaveAttribute('aria-hidden', 'true')
    expect(title.parentElement).toHaveClass('opacity-0')
    state.titled = true
    rerender(<TopBar kind="ipad" chrome={null} />)
    expect(title.parentElement).toHaveClass('opacity-100')
    main.remove()
  })

  it('with Back in the dock the head draws no pill and lets touches through, but keeps its room', () => {
    setDockOwnsBack(true)
    try {
      const { container } = render(<TopBar kind="ipad" chrome={null} />)
      const head = container.querySelector('[data-top-bar="ipad"]') as HTMLElement
      expect(within(head).queryByRole('button')).toBeNull()
      expect(head).toHaveClass('pointer-events-none')
      expect(head).not.toHaveClass('-mb-10')
    } finally {
      act(() => setDockOwnsBack(false))
    }
  })

  it('takes no room at rest and lets touches through', () => {
    const { container } = render(<TopBar kind="ipad" chrome={null} />)
    const head = container.querySelector('[data-top-bar="ipad"]')
    expect(head).toHaveAttribute('data-titled', 'false')
    expect(head).toHaveClass('pointer-events-none', '-mb-10')
  })

  it('on Academics it keeps its room at rest, so the title sits where the approved frames have it', () => {
    state.pathname = '/academics/classrooms'
    try {
      const { container } = render(<TopBar kind="ipad" chrome={null} />)
      const head = container.querySelector('[data-top-bar="ipad"]')
      expect(head).toHaveClass('pointer-events-none')
      expect(head).not.toHaveClass('-mb-10')
    } finally {
      state.pathname = '/home'
    }
  })

  describe('a pushed screen (kit ipadHead() .pback)', () => {
    afterEach(() => {
      state.pathname = '/home'
      state.canGoBack = false
      state.v2 = false
      state.globalRole = undefined
    })

    it('draws no "‹ Today" over the calendar in the v2 frame, where the dock holds it as a place', () => {
      state.pathname = '/calendar'
      state.v2 = true
      state.globalRole = 'TenantAdmin'
      const { container } = render(<TopBar kind="ipad" chrome={null} />)
      expect(container.querySelector('[data-back-pill]')).toBeNull()
      expect(container.querySelector('[data-top-bar="ipad"]')).toHaveClass('-mb-10', 'pointer-events-none')
    })

    it('keeps "‹ Today" over the calendar in the older frame, whose dock has no calendar for a principal', () => {
      state.pathname = '/calendar'
      const { container } = render(<TopBar kind="ipad" chrome={null} />)
      expect(within(container.querySelector('[data-top-bar="ipad"]') as HTMLElement).getByRole('button', { name: 'Today' })).toBeInTheDocument()
    })

    it('holds the glass "‹ Settings" pill at rest, named for the place it returns to; with no history it goes there', () => {
      state.pathname = '/settings/account'
      const { container } = render(<TopBar kind="ipad" chrome={null} />)
      const head = container.querySelector('[data-top-bar="ipad"]') as HTMLElement
      expect(head).not.toHaveClass('-mb-10', 'pointer-events-none')
      const pill = within(head).getByRole('button', { name: 'Settings' })
      expect(pill).toHaveClass('ef-glass-clear-control', 'rounded-full')
      fireEvent.click(pill)
      expect(navigate).toHaveBeenCalledWith({ to: '/settings' })
    })

    it('goes back through history when there is some', () => {
      state.pathname = '/academics/setup/year'
      state.canGoBack = true
      const { container } = render(<TopBar kind="ipad" chrome={null} />)
      fireEvent.click(within(container.querySelector('[data-top-bar="ipad"]') as HTMLElement).getByRole('button', { name: 'Academics' }))
      expect(historyBack).toHaveBeenCalledOnce()
    })

    it("uses the page's own words when its frame names them", () => {
      state.pathname = '/academics/setup/year'
      const onPress = vi.fn()
      const chrome = { chrome: 'pushed' as const, title: '2083', hideTabBar: false, pageBack: { label: 'School setup', onPress } }
      const { container } = render(<TopBar kind="ipad" chrome={chrome} />)
      fireEvent.click(within(container.querySelector('[data-top-bar="ipad"]') as HTMLElement).getByRole('button', { name: 'School setup' }))
      expect(onPress).toHaveBeenCalledOnce()
    })

    it('a place keeps the empty head', () => {
      state.pathname = '/academics/students'
      const { container } = render(<TopBar kind="ipad" chrome={null} />)
      expect(container.querySelector('[data-back-pill]')).toBeNull()
    })
  })
})

describe('the screen’s own actions in the bar (FS-7, kit .pact / .ih-act)', () => {
  it('upright, a root screen’s actions end the bar in short words, the full words their names', () => {
    state.pathname = '/academics/students'
    publishActions()
    const { container } = render(<TopBar kind="phone" chrome={{ chrome: 'root', title: 'Students', hideTabBar: false }} />)
    const bar = container.querySelector('[data-top-bar]') as HTMLElement
    const buttons = within(bar).getAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Select students', 'Admit a student'])
    const filled = within(bar).getByRole('button', { name: 'Admit a student' })
    expect(filled).toHaveTextContent(/^Admit$/)
    expect(filled).toHaveAttribute('data-bar-action', 'filled')
    expect(within(bar).getByRole('button', { name: 'Select students' })).toHaveClass('text-[rgb(var(--tint-ink))]')
    fireEvent.click(filled)
    expect(admit).toHaveBeenCalledTimes(1)
  })

  it('draws one filled button at most (P-2) and two actions at most', () => {
    published.push(
      publishPageActions({
        actions: [
          { label: 'One', kind: 'filled', onPress: vi.fn() },
          { label: 'Two', kind: 'filled', onPress: vi.fn() },
          { label: 'Three', onPress: vi.fn() },
        ],
      }),
    )
    render(<TopBar kind="phone" chrome={{ chrome: 'root', title: 'Students', hideTabBar: false }} />)
    expect(screen.getByRole('button', { name: 'One' })).toHaveAttribute('data-bar-action', 'filled')
    expect(screen.getByRole('button', { name: 'Two' })).toHaveAttribute('data-bar-action', 'plain')
    expect(screen.queryByRole('button', { name: 'Three' })).not.toBeInTheDocument()
  })

  it('a page that declares no chrome still gets its actions in the shell’s header', () => {
    state.pathname = '/finance/invoices'
    publishActions()
    render(<TopBar kind="phone" chrome={null} />)
    expect(screen.getByRole('button', { name: 'Admit a student' })).toBeInTheDocument()
  })

  it('a pushed screen keeps its actions to itself: the shell draws none', () => {
    publishActions()
    render(<TopBar kind="phone" chrome={{ chrome: 'pushed', title: 'Class 7 B', hideTabBar: false }} />)
    expect(screen.queryByRole('button', { name: 'Admit a student' })).not.toBeInTheDocument()
  })

  it('on its side, a root screen’s actions end the bar the same way', () => {
    setLandscapePhone()
    state.pathname = '/academics/students'
    publishActions()
    const { container } = render(<TopBar kind="phone" chrome={{ chrome: 'root', title: 'Students', hideTabBar: false }} />)
    const bar = container.querySelector('[data-top-bar]') as HTMLElement
    expect(within(bar).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Select students', 'Admit a student'])
  })

  it('iPad: inert and hidden at rest, the head takes no room; once titled they are live, in full words', () => {
    publishActions()
    const { container, rerender } = render(<TopBar kind="ipad" chrome={null} />)
    const head = container.querySelector('[data-top-bar="ipad"]') as HTMLElement
    const acts = head.querySelector('[data-head-actions]') as HTMLElement
    expect(acts).toHaveAttribute('data-head-actions', 'titled')
    expect(acts).toHaveAttribute('inert')
    expect(acts).toHaveClass('opacity-0')
    expect(head).toHaveClass('-mb-10', 'pointer-events-none')
    state.titled = true
    rerender(<TopBar kind="ipad" chrome={null} />)
    expect(acts).not.toHaveAttribute('inert')
    expect(acts).toHaveClass('opacity-100')
    expect(within(head).getByRole('button', { name: 'Admit a student' })).toHaveTextContent('Admit a student')
  })

  it('phone: a page that draws the school under its own line has the bar leave the name out', () => {
    state.schools = [schoolRow('scoggins'), schoolRow('himalayan')]
    const page = (names: boolean) => (
      <>
        <TopBar kind="phone" chrome={{ chrome: 'root', title: 'Finance', hideTabBar: false }} />
        {names && <PageSchoolLine plain />}
      </>
    )
    const { rerender } = render(page(false))
    expect(within(banner()).getByRole('button', { name: 'Scoggins Middle School' })).toBeInTheDocument()
    rerender(page(true))
    expect(within(banner()).queryByRole('button')).not.toBeInTheDocument()
  })

  it('the plain line has no chevron and opens the same list of schools', () => {
    state.schools = [schoolRow('scoggins'), schoolRow('himalayan')]
    render(<SchoolLine plain />)
    const line = screen.getByRole('button', { name: 'Scoggins Middle School' })
    expect(line.querySelector('svg')).toBeNull()
    // 24px is the smallest box the design sweep and WCAG 2.5.8 allow a target.
    expect(line).toHaveClass('min-h-6')
    fireEvent.click(line)
    expect(screen.getByText('school list')).toBeInTheDocument()
  })

  it('iPad: the school’s name under a page’s title opens the schools as a menu; with one school there is no line', () => {
    resetViewport()
    state.schools = [schoolRow('scoggins'), schoolRow('himalayan')]
    const { unmount } = render(<SchoolLine />)
    const line = screen.getByRole('button', { name: 'Scoggins Middle School' })
    expect(line).toHaveAttribute('aria-haspopup', 'menu')
    fireEvent.click(line)
    expect(line).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText(/Scoggins Middle School/, { selector: 'p' })).toBeInTheDocument()
    unmount()
    state.schools = [schoolRow('scoggins')]
    render(<SchoolLine />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('iPad: a page’s own controls go in the head, inert until it is titled, and leave with the page', () => {
    const next = vi.fn()
    const page = (shown: boolean) => (
      <>
        <TopBar kind="ipad" chrome={null} />
        {shown && (
          <HeadControls>
            <button type="button" onClick={next}>
              Next week
            </button>
          </HeadControls>
        )}
      </>
    )
    const { container, rerender } = render(page(true))
    const head = container.querySelector('[data-top-bar="ipad"]') as HTMLElement
    expect(within(head).getByText('Next week').closest('[data-head-actions]')).toHaveAttribute('inert')
    state.titled = true
    rerender(page(true))
    fireEvent.click(within(head).getByRole('button', { name: 'Next week' }))
    expect(next).toHaveBeenCalledTimes(1)
    rerender(page(false))
    expect(head.querySelector('[data-head-actions]')).toBeNull()
    expect(screen.queryByText('Next week')).toBeNull()
  })

  it('iPad: the title takes the middle, then the leading edge beside wide controls, then gives way (kit fit())', () => {
    state.titled = true
    publishActions()
    const box = (left: number, width: number) => ({ left, width, right: left + width, top: 0, bottom: 56, height: 56, x: left, y: 0, toJSON: () => '' }) as DOMRect
    let acts = 200
    const rects = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.matches('[data-top-bar="ipad"]') ? box(0, 1000) : this.matches('[data-head-actions]') ? box(976 - acts, acts) : box(0, 0)
    })
    const words = Range.prototype.getBoundingClientRect
    Range.prototype.getBoundingClientRect = () => box(0, 120)
    const at = () => {
      const { container, unmount } = render(<TopBar kind="ipad" chrome={null} />)
      const where = container.querySelector('[data-head-title]')?.getAttribute('data-head-title')
      unmount()
      return where
    }
    try {
      expect(at()).toBe('middle')
      acts = 560
      expect(at()).toBe('lead')
      acts = 900
      expect(at()).toBe('none')
    } finally {
      rects.mockRestore()
      Range.prototype.getBoundingClientRect = words
    }
  })

  it('iPad, at rest (kit ipadAction): the head holds the actions from the first frame and takes its room', () => {
    publishActions(true)
    const { container } = render(<TopBar kind="ipad" chrome={null} />)
    const head = container.querySelector('[data-top-bar="ipad"]') as HTMLElement
    expect(head).not.toHaveClass('-mb-10')
    expect(head).not.toHaveClass('pointer-events-none')
    const acts = head.querySelector('[data-head-actions]') as HTMLElement
    expect(acts).toHaveAttribute('data-head-actions', 'rest')
    expect(acts).not.toHaveAttribute('inert')
    fireEvent.click(within(head).getByRole('button', { name: 'Admit a student' }))
    expect(admit).toHaveBeenCalledTimes(1)
  })

  it('iPad: the job the dock carries is not repeated in the head (kit contextDock, .ih-act)', () => {
    publishActions()
    const list = publishDockPlace({ shape: 'list', kind: 'Student', jobs: { 'Admit a student': { onPress: admit } } })
    state.titled = true
    const { container } = render(<TopBar kind="ipad" chrome={null} />)
    const head = container.querySelector('[data-top-bar="ipad"]') as HTMLElement
    expect(within(head).getByRole('button', { name: 'Select students' })).toBeInTheDocument()
    expect(within(head).queryByRole('button', { name: 'Admit a student' })).not.toBeInTheDocument()
    act(() => list.release())
  })

  it('the desktop bar carries none: they stay in the page head', () => {
    publishActions(true)
    state.titled = true
    render(<TopBar kind="wide" chrome={null} />)
    expect(screen.queryByRole('button', { name: 'Admit a student' })).not.toBeInTheDocument()
  })
})
