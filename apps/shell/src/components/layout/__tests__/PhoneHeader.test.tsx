/**
 * Today's header (#756 SH-2, #717 plan A2 T1). Upright, Today is a root
 * screen titled "Today": no date line, no school name, no switcher (that
 * lives in the account sheet). On its side, the 44px bar keeps the school as
 * the title, named "Today, {name}", which opens the school sheet with 2+
 * schools and Your school for a one-school admin.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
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
vi.mock('../../../hooks/useSchoolChoices', () => ({
  useSchoolChoices: () => ({
    schools: state.schools,
    activeSchool: state.schools.find((s) => s.id === state.activeSchoolId),
    activeSchoolId: state.activeSchoolId,
    isTenantAdmin: state.isTenantAdmin,
  }),
}))
vi.mock('../SchoolSwitcher', () => ({ SchoolChoiceList: () => <p>school list</p> }))
vi.mock('../UserMenu', () => ({ UserMenu: () => <button type="button">Your account</button> }))
vi.mock('../TabBar', () => ({ TabBar: () => <nav aria-label="Main" /> }))

import { PhoneHeader } from '../PhoneHeader'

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
})

afterEach(() => resetViewport())

describe('Today upright: a root screen titled "Today" (SH-2)', () => {
  it('the h1 is the word Today alone, as every root screen: no date line, no school, no switcher; only search sits under it', () => {
    show()
    const h1 = within(banner()).getByRole('heading', { level: 1, name: 'Today' })
    expect(h1).toHaveClass('text-phone-title1', 'font-bold', 'leading-8.5')
    expect(h1).toHaveTextContent(/^Today$/)
    expect(within(banner()).getAllByRole('button').map((b) => b.textContent)).toEqual(['Search'])
  })

  it('has no switcher with two or more schools either: switching lives in the account sheet', () => {
    state.schools = [schoolRow('scoggins'), schoolRow('himalayan')]
    show()
    expect(within(banner()).getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    expect(within(banner()).getAllByRole('button').map((b) => b.textContent)).toEqual(['Search'])
    expect(screen.queryByText(/Scoggins/)).not.toBeInTheDocument()
  })

  it('reads the same once the page publishes its root chrome', () => {
    render(<PhoneHeader landscape={false} showTabs chrome={{ chrome: 'root', title: 'Today', hideTabBar: false }} />)
    expect(within(banner()).getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
  })

  it('other pages keep their own header', () => {
    state.pathname = '/settings/security'
    show()
    expect(screen.queryByRole('heading', { name: /^Today/ })).not.toBeInTheDocument()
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
