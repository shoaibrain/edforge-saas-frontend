/**
 * Today's root header (#717 plan A2 T1, I2): the school is the title, never
 * the word "Today"; a long name steps down and wraps, never cut; the h1 says
 * "Today, {name}"; the title opens the school sheet with 2+ schools and Your
 * school for a one-school admin; the live attendance strip shows counts while
 * classes are still to mark and ends by itself.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import type { School } from '@edforge/types'
import { schoolRow } from '@/test/personas'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../test-utils/phone'

const navigate = vi.hoisted(() => vi.fn())
const state = vi.hoisted(() => ({
  pathname: '/home',
  schools: [] as School[],
  activeSchoolId: 'school-sm',
  isTenantAdmin: false,
  user: { globalRole: 'StandardUser', assignments: { 'school-sm': 'Principal' } } as Record<string, unknown>,
  today: { status: 'ready', taken: 38, total: 41, rate: 93, notMarked: [] as Array<{ sectionId: string; name: string }> } as Record<string, unknown>,
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('../../../hooks/useSidebarModule', () => ({
  useSidebarModule: () => ({ moduleId: 'home', isSubModule: false, config: { title: 'Home', groups: [] } }),
  useActiveNavItem: () => null,
  usePathname: () => state.pathname,
}))
vi.mock('../../../hooks/useSecureNavItems', () => ({ useSecureNavGroups: (groups: unknown) => groups }))
vi.mock('../../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR', locale: 'en-US' }),
}))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }),
}))
vi.mock('../../../hooks/useSchoolChoices', () => ({
  useSchoolChoices: () => ({
    schools: state.schools,
    activeSchool: state.schools.find((s) => s.id === state.activeSchoolId),
    activeSchoolId: state.activeSchoolId,
    isTenantAdmin: state.isTenantAdmin,
  }),
}))
vi.mock('../../../hooks/useHomeData', () => ({
  formatRate: (rate: number) => rate.toFixed(1),
  useHomeAcademicYear: () => ({ data: { yearId: 'year-1' } }),
  useTodayAttendanceSummary: () => state.today,
}))
vi.mock('../SchoolSwitcher', () => ({ SchoolChoiceList: () => <p>school list</p> }))
vi.mock('../UserMenu', () => ({ UserMenu: () => <button type="button">Your account</button> }))
vi.mock('../TabBar', () => ({ TabBar: () => <nav aria-label="Main" /> }))

import { PhoneHeader } from '../PhoneHeader'
import { setTodayHero } from '../../../lib/today-hero'

const LONG = 'Shree Annapurna Valley Secondary English Boarding School'

const show = (landscape = false) => render(<PhoneHeader landscape={landscape} showTabs chrome={null} />)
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
  state.user = { globalRole: 'StandardUser', assignments: { 'school-sm': 'Principal' } }
  state.today = { status: 'ready', taken: 38, total: 41, rate: 93, notMarked: [
    { sectionId: 's1', name: 'Grade 5 B' },
    { sectionId: 's2', name: 'Grade 6 A' },
    { sectionId: 's3', name: 'Grade 8 C' },
  ] }
})

afterEach(() => resetViewport())

describe('Today header — the school is the title', () => {
  it('shows the school as the h1, named "Today, {school}", with the date as its caption', () => {
    show()
    const h1 = within(banner()).getByRole('heading', { level: 1, name: 'Today, Scoggins Middle School' })
    expect(h1).toHaveTextContent('Scoggins Middle School')
    expect(h1).not.toHaveTextContent(/^Today/)
    expect(within(banner()).getByText(/\d{4}/)).toBeInTheDocument()
  })

  it('a short name is 26px; a long one steps down to 20px and wraps in balanced lines, never cut', () => {
    const { unmount } = show()
    expect(within(banner()).getByRole('heading', { level: 1 })).toHaveClass('text-[1.625rem]')
    unmount()
    state.schools = [schoolRow('scoggins', { name: LONG })]
    show()
    const h1 = within(banner()).getByRole('heading', { level: 1, name: `Today, ${LONG}` })
    expect(h1).toHaveClass('text-[1.25rem]', 'text-balance', 'break-words')
    expect(h1).not.toHaveClass('truncate')
    expect(h1).toHaveTextContent(LONG)
  })

  it('shows the short name when the school set one, and the h1 is named by the words on screen', () => {
    state.schools = [{ ...schoolRow('scoggins', { name: LONG }), shortName: 'Scoggins' } as School]
    show()
    const h1 = within(banner()).getByRole('heading', { level: 1, name: 'Today, Scoggins' })
    expect(h1).toHaveTextContent(/^Scoggins$/)
    expect(h1).toHaveClass('text-[1.625rem]')
  })

  it('with two or more schools the title opens the school sheet', () => {
    state.schools = [schoolRow('scoggins'), schoolRow('himalayan')]
    show()
    const h1 = within(banner()).getByRole('heading', { level: 1, name: 'Today, Scoggins Middle School' })
    fireEvent.click(within(h1).getByRole('button', { name: 'Scoggins Middle School. Choose a school' }))
    expect(screen.getByRole('dialog', { name: 'Choose a school' })).toBeInTheDocument()
    expect(screen.getByText('school list')).toBeInTheDocument()
  })

  it('a one-school admin’s title opens Your school', () => {
    state.isTenantAdmin = true
    state.user = { globalRole: 'TenantAdmin', assignments: {} }
    show()
    fireEvent.click(within(banner()).getByRole('button', { name: 'Scoggins Middle School. Open your school' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/schools' })
  })

  it('a one-school principal’s title is plain: nothing to choose', () => {
    show()
    expect(within(banner()).queryByRole('button', { name: /Scoggins/ })).not.toBeInTheDocument()
  })

  it('in landscape the title is one line in the 44px bar, still named in full', () => {
    state.schools = [schoolRow('scoggins', { name: LONG })]
    show(true)
    const h1 = within(banner()).getByRole('heading', { level: 1, name: `Today, ${LONG}` })
    expect(h1).toHaveClass('truncate')
    expect(within(banner()).queryByRole('button', { name: /^Attendance/ })).not.toBeInTheDocument()
  })

  it('other pages keep their own header', () => {
    state.pathname = '/settings/security'
    show()
    expect(screen.queryByRole('heading', { name: /^Today/ })).not.toBeInTheDocument()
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
    render(<PhoneHeader landscape showTabs chrome={{ chrome: 'root', title: 'वित्त', hideTabBar: false }} />)
    const h1 = within(banner()).getByRole('heading', { level: 1, name: 'वित्त' })
    expect(h1).toHaveClass('truncate')
    expect(box(h1)).toHaveClass('min-w-28', 'flex-none', 'max-w-[40%]')
    expect(within(banner()).getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
  })

  it('in portrait the root title keeps its large wrapping style', () => {
    state.pathname = '/finance'
    render(<PhoneHeader landscape={false} showTabs chrome={{ chrome: 'root', title: 'Finance', hideTabBar: false }} />)
    expect(within(banner()).getByRole('heading', { level: 1, name: 'Finance' })).not.toHaveClass('truncate')
  })
})

describe('Live attendance strip (I2)', () => {
  it('shows counts only at a glance; a tap shows the classes still to mark and the way to them', () => {
    show()
    const strip = within(banner()).getByRole('button', { name: 'Attendance: 38 of 41 classes marked. Show the classes' })
    expect(strip).toHaveTextContent('38/41')
    expect(strip).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Grade 5 B')).not.toBeInTheDocument()

    fireEvent.click(strip)
    expect(strip).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('38 of 41 classes')).toBeInTheDocument()
    expect(screen.getByText('93.0% present so far')).toBeInTheDocument()
    const left = screen.getByRole('region', { name: 'Not marked yet' })
    expect(within(left).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Grade 5 B', 'Grade 6 A', 'Grade 8 C'])
    const open = screen.getByRole('link', { name: 'Open the 3 classes' })
    expect(open).toHaveAttribute('href', '/academics/classrooms?tab=attendance')
    fireEvent.click(open)
    expect(navigate).toHaveBeenCalledWith({ href: '/academics/classrooms?tab=attendance' })
  })

  it('ends by itself once every class is marked', () => {
    state.today = { status: 'ready', taken: 41, total: 41, rate: 94, notMarked: [] }
    show()
    expect(within(banner()).queryByRole('button', { name: /^Attendance/ })).not.toBeInTheDocument()
  })

  it('is absent while today loads and on a day with no school', () => {
    state.today = { status: 'loading', taken: 0, total: 0, rate: null, notMarked: [] }
    const { unmount } = show()
    expect(within(banner()).queryByRole('button', { name: /^Attendance/ })).not.toBeInTheDocument()
    unmount()
    state.today = { status: 'no_school', taken: 0, total: 0, rate: null, notMarked: [] }
    show()
    expect(within(banner()).queryByRole('button', { name: /^Attendance/ })).not.toBeInTheDocument()
  })

  it('waits until Today’s moment card has scrolled away, so it never repeats the card under it (L-08)', () => {
    let report: (entries: Array<{ isIntersecting: boolean }>) => void = () => {}
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: typeof report) {
          report = cb
        }
        observe() {}
        disconnect() {}
      },
    )
    const card = document.createElement('div')
    try {
      act(() => setTodayHero(card))
      show()
      const strip = () => within(banner()).queryByRole('button', { name: /^Attendance/ })
      expect(strip()).not.toBeInTheDocument()
      act(() => report([{ isIntersecting: true }]))
      expect(strip()).not.toBeInTheDocument()
      act(() => report([{ isIntersecting: false }]))
      expect(strip()).toHaveTextContent('38/41')
      act(() => report([{ isIntersecting: true }]))
      expect(strip()).not.toBeInTheDocument()
    } finally {
      act(() => setTodayHero(null))
      vi.unstubAllGlobals()
    }
  })

  it('is for the principal and the admin, not a teacher', () => {
    state.user = { globalRole: 'StandardUser', assignments: { 'school-sm': 'Teacher' } }
    show()
    expect(within(banner()).queryByRole('button', { name: /^Attendance/ })).not.toBeInTheDocument()
  })
})
