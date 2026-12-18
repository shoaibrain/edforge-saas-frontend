/**
 * The one top bar (FS-7), ported from the phone header and the wide header
 * tests. Upright, a root screen has a clear 52px bar and the large title in
 * the display face below it; with several schools the school's name under the
 * title opens the school list (kit `schoolLine`). Inside a module (admin,
 * principal), you end the bar. On its side, the 44px bar keeps the school as
 * Today's title, named "Today, {name}". Wide, the bar carries the trail, the
 * sidebar toggle (desktop only) and, once a surface registers, search.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import type { School } from '@edforge/types'
import { registerSearch } from '@edforge/config/search-channel'
import { publishPageActions, type PageActionsHandle } from '@edforge/config/phone-chrome'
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
  useSidebarModule: () => ({ moduleId: 'home', isSubModule: false, config: { title: 'Home', groups: [] } }),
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
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: { name: 'Ada Park', displayName: 'Ada Park' } }),
}))
vi.mock('../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => undefined }))
vi.mock('../../../lib/phone-persona', async (importOriginal) => ({
  ...(await importOriginal<typeof PhonePersonaModule>()),
  phonePersona: () => state.persona,
}))
vi.mock('../SchoolSwitcher', () => ({ SchoolChoiceList: () => <p>school list</p> }))
vi.mock('../AccountSheet', () => ({ AccountAvatarButton: () => <button type="button">Your account</button>, AccountSheet: () => null }))
vi.mock('../Breadcrumbs', () => ({ Breadcrumbs: () => <nav aria-label="Breadcrumb navigation" /> }))
vi.mock('../TabBar', () => ({ InlineTabs: () => <nav aria-label="Main" /> }))

import { TopBar } from '../TopBar'

const LONG = 'Shree Annapurna Valley Secondary English Boarding School'

const show = (landscape = false) => render(<TopBar kind={landscape ? 'phone-landscape' : 'phone'} showTabs chrome={null} />)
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

describe('Today upright: a root screen titled "Today" (SH-2, FS-7)', () => {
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

  it('with two or more schools the school under the title opens the school list', () => {
    state.schools = [schoolRow('scoggins'), schoolRow('himalayan')]
    show()
    expect(within(banner()).getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    fireEvent.click(within(banner()).getByRole('button', { name: 'Scoggins Middle School. Choose a school' }))
    expect(screen.getByRole('dialog', { name: 'Choose a school' })).toBeInTheDocument()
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

  it('a pushed page draws its own bar: the shell draws none', () => {
    const { container } = render(<TopBar kind="phone" chrome={{ chrome: 'pushed', title: 'Class 7 B', hideTabBar: false }} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('inside a module, an admin or principal finds you at the end of the bar (DK-10)', () => {
    state.pathname = '/finance'
    render(<TopBar kind="phone" chrome={{ chrome: 'root', title: 'Finance', hideTabBar: false }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Your account, Ada Park' }))
    expect(openAccountSheet).toHaveBeenCalledTimes(1)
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

describe('Today on its side: the school is the title in the 44px bar', () => {
  beforeEach(() => setLandscapePhone())

  it('shows the school as a one-line h1, named "Today, {school}"', () => {
    state.schools = [schoolRow('scoggins', { name: LONG })]
    show(true)
    const h1 = within(banner()).getByRole('heading', { level: 1, name: `Today, ${LONG}` })
    expect(h1).toHaveClass('truncate')
    expect(h1).toHaveTextContent(LONG)
  })

  it('shows the short name when the school set one, and the h1 is named by the words on screen', () => {
    state.schools = [{ ...schoolRow('scoggins', { name: LONG }), shortName: 'Scoggins' } as School]
    show(true)
    expect(within(banner()).getByRole('heading', { level: 1, name: 'Today, Scoggins' })).toHaveTextContent(/^Scoggins$/)
  })

  it('with two or more schools the title opens the school sheet', () => {
    state.schools = [schoolRow('scoggins'), schoolRow('himalayan')]
    show(true)
    const h1 = within(banner()).getByRole('heading', { level: 1, name: 'Today, Scoggins Middle School' })
    fireEvent.click(within(h1).getByRole('button', { name: 'Scoggins Middle School. Choose a school' }))
    expect(screen.getByRole('dialog', { name: 'Choose a school' })).toBeInTheDocument()
    expect(screen.getByText('school list')).toBeInTheDocument()
  })

  it('a one-school admin’s title opens Your school', () => {
    state.isTenantAdmin = true
    show(true)
    fireEvent.click(within(banner()).getByRole('button', { name: 'Scoggins Middle School. Open your school' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/schools' })
  })

  it('a one-school principal’s title is plain: nothing to choose', () => {
    show(true)
    expect(within(banner()).queryByRole('button', { name: /Scoggins/ })).not.toBeInTheDocument()
  })
})

describe('Landscape title beside the inline tabs (L-05)', () => {
  afterEach(async () => {
    await initI18n().changeLanguage('en')
  })

  const box = (heading: HTMLElement) => heading.parentElement as HTMLElement

  it('Today keeps at least 7rem for the school before the tabs, in Nepali too', async () => {
    setLandscapePhone()
    await initI18n().changeLanguage('ne')
    show(true)
    const h1 = within(banner()).getByRole('heading', { level: 1 })
    expect(box(h1)).toHaveClass('min-w-28', 'flex-none', 'max-w-[40%]')
    expect(box(h1)).not.toHaveClass('min-w-0')
  })

  it('a root page title keeps at least 7rem before the tabs, in Nepali too', async () => {
    setLandscapePhone()
    await initI18n().changeLanguage('ne')
    state.pathname = '/finance'
    render(<TopBar kind="phone-landscape" showTabs chrome={{ chrome: 'root', title: 'वित्त', hideTabBar: false }} />)
    const h1 = within(banner()).getByRole('heading', { level: 1, name: 'वित्त' })
    expect(h1).toHaveClass('truncate')
    expect(box(h1)).toHaveClass('min-w-28', 'flex-none', 'max-w-[40%]')
    expect(within(banner()).getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
  })

  it('in portrait the root title keeps its large wrapping style', () => {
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

  it('once a search surface registers, the field opens it', () => {
    const handler = vi.fn()
    const unregister = registerSearch(handler)
    render(<TopBar kind="wide" chrome={null} />)
    const field = screen.getByRole('button', { name: 'Search for a name' })
    fireEvent.click(field)
    expect(handler).toHaveBeenCalledTimes(1)
    unregister()
  })
})

describe('the iPad head (FS-7)', () => {
  it('takes no room at rest and lets touches through', () => {
    const { container } = render(<TopBar kind="ipad" chrome={null} />)
    const head = container.querySelector('[data-top-bar="ipad"]')
    expect(head).toHaveAttribute('data-titled', 'false')
    expect(head).toHaveClass('pointer-events-none', '-mb-10')
  })

  describe('a pushed screen (kit ipadHead() .pback)', () => {
    afterEach(() => {
      state.pathname = '/home'
      state.canGoBack = false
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

    it.each([
      ['/academics/students/2f9c1a7e-0b4d-4c55-9a51-3d1e8f6a2b10', 'Students'],
      ['/academics/exams/exam-1', 'Exams'],
      ['/academics/curriculum', 'Academics'],
    ])("an Academics page opened from a list (%s) holds the glass pill back to it, '%s'", (path, place) => {
      state.pathname = path
      state.persona = 'admin'
      const { container } = render(<TopBar kind="ipad" chrome={null} />)
      const head = container.querySelector('[data-top-bar="ipad"]') as HTMLElement
      expect(head).not.toHaveClass('-mb-10', 'pointer-events-none')
      expect(within(head).getByRole('button', { name: place })).toHaveClass('ef-glass-clear-control')
      state.persona = 'principal'
    })

    it('a place keeps the empty head', () => {
      state.pathname = '/academics/students'
      const { container } = render(<TopBar kind="ipad" chrome={null} />)
      expect(container.querySelector('[data-back-pill]')).toBeNull()
    })
  })
})

describe('the screen’s own actions in the bar (FS-7, kit .pact / .ih-act)', () => {
  it('upright, a root screen’s actions end the bar in short words, before you, the full words their names', () => {
    state.pathname = '/academics/students'
    publishActions()
    const { container } = render(<TopBar kind="phone" chrome={{ chrome: 'root', title: 'Students', hideTabBar: false }} />)
    const bar = container.querySelector('[data-top-bar]') as HTMLElement
    const buttons = within(bar).getAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Select students', 'Admit a student', 'Your account, Ada Park'])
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

  it('a pushed screen keeps its own bar: the shell draws no actions', () => {
    publishActions()
    const { container } = render(<TopBar kind="phone" chrome={{ chrome: 'pushed', title: 'Class 7 B', hideTabBar: false }} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('on its side, the actions sit before your account', () => {
    setLandscapePhone()
    publishActions()
    render(<TopBar kind="phone-landscape" showTabs chrome={{ chrome: 'root', title: 'Students', hideTabBar: false }} />)
    const names = within(banner())
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label') ?? b.textContent)
    expect(names.slice(-3)).toEqual(['Select students', 'Admit a student', 'Your account'])
  })

  it('Exams on a phone: the top bar carries Plan an exam upright and on its side (AC-11)', () => {
    state.pathname = '/academics/exams'
    const plan = vi.fn()
    published.push(publishPageActions({ actions: [{ label: 'Plan an exam', short: 'Plan exam', kind: 'filled', onPress: plan }] }))
    const upright = render(<TopBar kind="phone" chrome={{ chrome: 'root', title: 'Exams', hideTabBar: false }} />)
    const button = within(upright.container.querySelector('[data-top-bar]') as HTMLElement).getByRole('button', { name: 'Plan an exam' })
    expect(button).toHaveTextContent(/^Plan exam$/)
    expect(button).toHaveAttribute('data-bar-action', 'filled')
    fireEvent.click(button)
    expect(plan).toHaveBeenCalledTimes(1)
    upright.unmount()
    setLandscapePhone()
    render(<TopBar kind="phone-landscape" showTabs chrome={{ chrome: 'root', title: 'Exams', hideTabBar: false }} />)
    fireEvent.click(within(banner()).getByRole('button', { name: 'Plan an exam' }))
    expect(plan).toHaveBeenCalledTimes(2)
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

  it('the desktop bar carries none: they stay in the page head', () => {
    publishActions(true)
    state.titled = true
    render(<TopBar kind="wide" chrome={null} />)
    expect(screen.queryByRole('button', { name: 'Admit a student' })).not.toBeInTheDocument()
  })
})
