/**
 * The desktop sidebar per persona (P-4, S7-05): each role's places with
 * Calendar and Settings; inside a module, "‹ Today", the module's name and
 * its places. The lit item: Today on /home, the place a pushed screen belongs
 * to, the Overview for a page linked from it.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

const state = vi.hoisted(() => ({ path: '/home', user: null as Record<string, unknown> | null, counts: {} as Record<string, number> }))

vi.mock('@tanstack/react-router', () => ({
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

import { Sidebar } from '../Sidebar'

const ADMIN = { globalRole: 'TenantAdmin', assignments: {} }
const at = (role: string) => ({ globalRole: 'StandardUser', assignments: { 'school-1': role } })

function sidebar(path: string, user: Record<string, unknown>, counts: Record<string, number> = {}) {
  Object.assign(state, { path, user, counts })
  render(<Sidebar />)
  return screen.getByRole('navigation', { name: 'Sidebar navigation' })
}

const names = (nav: HTMLElement) => within(nav).getAllByRole('link').map((a) => a.getAttribute('aria-label'))
const lit = (nav: HTMLElement) => within(nav).getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page').map((a) => a.getAttribute('aria-label'))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('Level 1: the persona places', () => {
  it('admin: Today, Academics, People, Finance, then Calendar and Settings; Today lit on /home', () => {
    const nav = sidebar('/home', ADMIN)
    expect(names(nav)).toEqual(['Today', 'Academics', 'People', 'Finance', 'Calendar', 'Settings'])
    expect(lit(nav)).toEqual(['Today'])
    expect(within(nav).queryByRole('link', { name: 'Back to Today' })).toBeNull()
  })

  it('principal: no Finance place', () => {
    expect(names(sidebar('/home', at('VicePrincipal')))).toEqual(['Today', 'Academics', 'People', 'Calendar', 'Settings'])
  })

  it('teacher: Today, Classrooms, Students, Calendar, Settings; a classroom lights Classrooms; no Level 2', () => {
    const nav = sidebar('/academics/classrooms/sec-7a', at('Teacher'))
    expect(names(nav)).toEqual(['Today', 'Classrooms', 'Students', 'Calendar', 'Settings'])
    expect(lit(nav)).toEqual(['Classrooms'])
  })

  it('accountant: Today, Payments, Invoices, Student accounts, Also in Finance (Agreements, Fee structures), Calendar, Settings', () => {
    const nav = sidebar('/finance/invoices/inv-1', at('Accountant'))
    expect(names(nav)).toEqual(['Today', 'Payments', 'Invoices', 'Student accounts', 'Agreements', 'Fee structures', 'Calendar', 'Settings'])
    const also = within(nav).getByRole('group', { name: 'Also in Finance' })
    expect(within(also).getAllByRole('link').map((a) => a.getAttribute('aria-label'))).toEqual(['Agreements', 'Fee structures'])
    expect(lit(nav)).toEqual(['Invoices'])
  })

  it('the Schools hub draws Level 1 with nothing lit', () => {
    expect(lit(sidebar('/schools', ADMIN))).toEqual([])
  })
})

describe('Level 2: inside a module', () => {
  it('"‹ Today", the module name, its places and Setup; a pushed classroom lights Classrooms', () => {
    const nav = sidebar('/academics/classrooms/sec-7a', ADMIN)
    expect(within(nav).getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/home')
    expect(within(nav).getByRole('heading', { level: 2, name: 'Academics' })).toBeInTheDocument()
    expect(names(nav)).toEqual(['Back to Today', 'Overview', 'Students', 'Classrooms', 'Exams', 'Calendar', 'School setup'])
    expect(lit(nav)).toEqual(['Classrooms'])
  })

  it('a page linked from the Overview lights the Overview', () => {
    expect(lit(sidebar('/academics/curriculum/course-1', at('Principal')))).toEqual(['Overview'])
  })

  it('Settings is Level 2 for every persona: You, This school, Organization', () => {
    const nav = sidebar('/settings/preferences', at('Teacher'))
    expect(within(nav).getByRole('heading', { level: 2, name: 'Settings' })).toBeInTheDocument()
    expect(lit(nav)).toEqual(['Preferences'])
  })
})

it('a student keeps the portal sidebar under Home', () => {
  const nav = sidebar('/home', at('Student'))
  expect(names(nav)).toEqual(['Home', 'My Grades', 'My Attendance', 'My Schedule', 'Settings'])
  expect(lit(nav)).toEqual(['Home'])
})

describe('Settings and Calendar in the new shell (S7-11)', () => {
  it('Settings: "‹ Today", Settings, then You / This school / Organization with the activity log in Organization', () => {
    const nav = sidebar('/settings/school', ADMIN)
    expect(within(nav).getByRole('link', { name: 'Back to Today' })).toBeInTheDocument()
    const org = within(nav).getByRole('group', { name: /^organization$/i })
    expect(within(org).getAllByRole('link').at(-1)).toHaveAccessibleName('Activity log')
    expect(lit(nav)).toEqual(['School profile'])
  })

  it('Calendar keeps the persona places with Calendar lit', () => {
    const nav = sidebar('/calendar', at('Principal'))
    expect(names(nav)).toEqual(['Today', 'Academics', 'People', 'Calendar', 'Settings'])
    expect(lit(nav)).toEqual(['Calendar'])
  })
})

describe('Needs you badges (S7-09)', () => {
  const badges = (nav: HTMLElement) =>
    Array.from(nav.querySelectorAll('[data-sidebar-badge]')).map((b) => [b.closest('a')!.getAttribute('data-sidebar-item'), b.textContent])

  it("Level 1: a module place carries the module's lead count, named in the link", () => {
    const nav = sidebar('/home', ADMIN, { classesNotMarked: 6, examsToPublish: 2, staffCantSignIn: 0, accountsOverdue30: 3 })
    expect(badges(nav)).toEqual([['academics', '6'], ['finance', '3']])
    expect(within(nav).getByRole('link', { name: 'Academics, 6 need you' })).toBeInTheDocument()
  })

  it('an unknown count draws no badge, never a 0', () => {
    expect(badges(sidebar('/home', ADMIN, {}))).toEqual([])
  })

  it('Level 2: each Needs you item on its place (P-4: Classrooms 6, Exams 2)', () => {
    expect(badges(sidebar('/academics/students', ADMIN, { classesNotMarked: 6, examsToPublish: 2 }))).toEqual([['classrooms', '6'], ['exams', '2']])
  })

  it('no badge on the lit place', () => {
    expect(badges(sidebar('/academics/classrooms', ADMIN, { classesNotMarked: 6, examsToPublish: 2 }))).toEqual([['exams', '2']])
  })

  it("a teacher's Classrooms carries the teacher's own classes not marked", () => {
    expect(badges(sidebar('/home', at('Teacher'), { classesNotMarked: 1 }))).toEqual([['classes', '1']])
  })

  it("an accountant's Invoices carries the drafts to issue, 99+ past 99; a standing count (accounts overdue) draws none", () => {
    expect(badges(sidebar('/home', at('Accountant'), { accountsOverdue30: 120, invoicesToIssue: 140 }))).toEqual([['invoices', '99+']])
  })

  it('the Schools hub draws none', () => {
    expect(badges(sidebar('/schools', ADMIN, { classesNotMarked: 6 }))).toEqual([])
  })
})
