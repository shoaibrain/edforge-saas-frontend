/**
 * The desktop sidebar per persona (D-16, P-4): each role's places in their
 * glyphs, then Calendar and Settings below the line; inside a module the
 * module opens in place with its pages under it. The lit item: Today on
 * /home, the place a pushed screen belongs to, the Overview for a page linked
 * from it. Folded, the rail draws the same places without the pages.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

const state = vi.hoisted(() => ({ path: '/home', user: null as Record<string, unknown> | null, counts: {} as Record<string, number> }))

vi.mock('@tanstack/react-router', () => ({
  // As the router does: any link to the current URL comes back marked as the page.
  useLinkProps: ({ to }: { to: string }) => ({ href: to, ...(to === state.path ? { 'aria-current': 'page', 'data-status': 'active', className: 'active' } : {}) }),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: state.path, search: {}, searchStr: '' } }),
  Link: ({ to, children, activeOptions: _activeOptions, ...rest }: { to: string; children: ReactNode; activeOptions?: unknown }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
// The badges' counts, as the cache would hold them (S7-09).
vi.mock('../../../hooks/useDockCounts', () => ({ useDockCounts: () => state.counts }))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../hooks/useSecureNavItems', () => ({ useSecureNavGroups: (groups: unknown) => groups }))

vi.mock('../SchoolSwitcher', () => ({ SidebarSchoolHead: () => <div data-school-head="" /> }))
vi.mock('../AccountMenu', () => ({ AccountMenu: ({ label }: { label: string }) => <button type="button" aria-label={label} /> }))
vi.mock('../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserAvatar: () => undefined }))

import { Sidebar } from '../Sidebar'

const ADMIN = { name: 'Asha Thapa', globalRole: 'TenantAdmin', assignments: {} }
const at = (role: string) => ({ name: 'Ramesh Adhikari', globalRole: 'StandardUser', assignments: { 'school-1': role } })

function sidebar(path: string, user: Record<string, unknown>, counts: Record<string, number> = {}, folded = false) {
  Object.assign(state, { path, user, counts })
  const { container } = render(<Sidebar folded={folded} />)
  return container.querySelector('aside') as HTMLElement
}

const name = (a: Element) => a.querySelector('.sb-l')?.textContent
const places = (side: HTMLElement) => Array.from(side.querySelectorAll('a.sb:not(.sub2)')).map(name)
const pages = (side: HTMLElement) => Array.from(side.querySelectorAll('a.sub2')).map(name)
const lit = (side: HTMLElement) => Array.from(side.querySelectorAll('a[aria-current="page"]')).map(name)
const open = (side: HTMLElement) => Array.from(side.querySelectorAll('a[data-expanded]')).map(name)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('the persona places', () => {
  it('admin: Today, Academics, People, Finance, then Calendar and Settings below the line; Today lit on /home', () => {
    const side = sidebar('/home', ADMIN)
    expect(places(side)).toEqual(['Today', 'Academics', 'People', 'Finance', 'Calendar', 'Settings'])
    expect(lit(side)).toEqual(['Today'])
    expect(side.querySelectorAll('.sep')).toHaveLength(1)
    expect(side.querySelector('[data-school-head]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Your account, Asha Thapa' })).toBeInTheDocument()
  })

  it("draws EdForge's own glyphs, filled where you are (DK-14)", () => {
    const side = sidebar('/home', ADMIN)
    const today = side.querySelector('a[data-sidebar-item="home"] svg.ef-dg')
    expect(today).toHaveAttribute('data-on', 'true')
    expect(side.querySelector('a[data-sidebar-item="academics"] svg.ef-dg')).not.toHaveAttribute('data-on')
  })

  it('principal: no Finance place', () => {
    expect(places(sidebar('/home', at('VicePrincipal')))).toEqual(['Today', 'Academics', 'People', 'Calendar', 'Settings'])
  })

  it('teacher: Today, Classes, Students, Calendar, Settings; a classroom lights Classes; no module opens', () => {
    const side = sidebar('/academics/classrooms/sec-7a', at('Teacher'))
    expect(places(side)).toEqual(['Today', 'Classrooms', 'Students', 'Calendar', 'Settings'])
    expect(lit(side)).toEqual(['Classrooms'])
    expect(pages(side)).toEqual([])
  })

  it("accountant: Finance's own places, its other pages, then Calendar and Settings", () => {
    const side = sidebar('/finance/invoices/inv-1', at('Accountant'))
    expect(places(side)).toEqual(['Today', 'Payments', 'Invoices', 'Accounts', 'Payment plans', 'Fee setup', 'Calendar', 'Settings'])
    expect(lit(side)).toEqual(['Invoices'])
  })

  it('the Schools hub lights nothing', () => {
    expect(lit(sidebar('/schools', ADMIN))).toEqual([])
  })
})

describe('inside a module: it opens in place', () => {
  it("the module's pages are the dock's four; a pushed classroom lights Classes", () => {
    const side = sidebar('/academics/classrooms/sec-7a', ADMIN)
    expect(open(side)).toEqual(['Academics'])
    expect(pages(side)).toEqual(['Overview', 'Students', 'Classes', 'Exams'])
    expect(lit(side)).toEqual(['Classes'])
    // The other places stay, so another area is one click away.
    expect(places(side)).toEqual(['Today', 'Academics', 'People', 'Finance', 'Calendar', 'Settings'])
  })

  it("a module's landing page selects its Overview only, never the module's place too", () => {
    for (const [path, module] of [['/academics', 'Academics'], ['/people', 'People'], ['/finance', 'Finance']] as const) {
      const side = sidebar(path, ADMIN)
      expect(lit(side)).toEqual(['Overview'])
      expect(open(side)).toEqual([module])
    }
  })

  it('a page linked from the Overview lights the Overview', () => {
    expect(lit(sidebar('/academics/curriculum/course-1', at('Principal')))).toEqual(['Overview'])
  })

  it('Settings opens under Settings for every persona, the activity log closing Organization', () => {
    const side = sidebar('/settings/school', ADMIN)
    expect(open(side)).toEqual(['Settings'])
    expect(pages(side).at(-1)).toBe('Activity log')
    expect(lit(side)).toEqual(['School profile'])
    expect(lit(sidebar('/settings/preferences', at('Teacher')))).toEqual(['Preferences'])
  })

  it('Calendar keeps the places with Calendar lit', () => {
    const side = sidebar('/calendar', at('Principal'))
    expect(lit(side)).toEqual(['Calendar'])
    expect(pages(side)).toEqual([])
  })
})

describe('folded to the rail (N-12)', () => {
  it('the same places, no pages, the module place lit, names as the links\' names', () => {
    const side = sidebar('/academics/classrooms', ADMIN, {}, true)
    expect(side).toHaveAttribute('data-folded', 'true')
    expect(places(side)).toEqual(['Today', 'Academics', 'People', 'Finance', 'Calendar', 'Settings'])
    expect(pages(side)).toEqual([])
    expect(lit(side)).toEqual(['Academics'])
    expect(within(side).getByRole('link', { name: 'People' })).toBeInTheDocument()
  })
})

it("a family's sidebar is the frame's: Today, (Fees,) Calendar, then Settings", () => {
  const student = sidebar('/home', at('Student'))
  expect(places(student)).toEqual(['Today', 'Calendar', 'Settings'])
  expect(lit(student)).toEqual(['Today'])
  expect(lit(sidebar('/calendar', at('Student')))).toEqual(['Calendar'])
  const parent = sidebar('/parent-portal/attendance', at('Parent'))
  expect(places(parent)).toEqual(['Today', 'Fees', 'Calendar', 'Settings'])
  expect(lit(parent)).toEqual(['Today'])
  expect(lit(sidebar('/calendar', at('Parent')))).toEqual(['Calendar'])
})

describe('Needs you badges (S7-09)', () => {
  const badges = (side: HTMLElement) =>
    Array.from(side.querySelectorAll('[data-sidebar-badge]')).map((b) => [b.closest('a')!.getAttribute('data-sidebar-item'), b.textContent])

  it("a module place carries the module's lead count, named in the link", () => {
    const side = sidebar('/home', ADMIN, { classesNotMarked: 6, examsToPublish: 2, staffCantSignIn: 0, accountsOverdue30: 3 })
    expect(badges(side)).toEqual([['academics', '6'], ['finance', '3']])
    expect(within(side).getByRole('link', { name: 'Academics 6, need you' })).toBeInTheDocument()
  })

  it('an unknown count draws no badge, never a 0', () => {
    expect(badges(sidebar('/home', ADMIN, {}))).toEqual([])
  })

  it('inside a module each Needs you item is on its page, and the open place carries none', () => {
    expect(badges(sidebar('/academics/students', ADMIN, { classesNotMarked: 6, examsToPublish: 2 }))).toEqual([['classrooms', '6'], ['exams', '2']])
  })

  it('no badge on the lit page', () => {
    expect(badges(sidebar('/academics/classrooms', ADMIN, { classesNotMarked: 6, examsToPublish: 2 }))).toEqual([['exams', '2']])
  })

  it("a teacher's Classes carries the teacher's own classes not marked", () => {
    expect(badges(sidebar('/home', at('Teacher'), { classesNotMarked: 1 }))).toEqual([['classes', '1']])
  })

  it("an accountant's Invoices carries the drafts to issue, 99+ past 99; a standing count carries none", () => {
    expect(badges(sidebar('/home', at('Accountant'), { invoicesToIssue: 120, accountsOverdue30: 4 }))).toEqual([['invoices', '99+']])
  })

  it('the Schools hub draws none', () => {
    expect(badges(sidebar('/schools', ADMIN, { classesNotMarked: 6 }))).toEqual([])
  })
})
