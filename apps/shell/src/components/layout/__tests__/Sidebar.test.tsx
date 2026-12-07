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

const state = vi.hoisted(() => ({ path: '/home', user: null as Record<string, unknown> | null }))

vi.mock('@tanstack/react-router', () => ({
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: state.path, search: {}, searchStr: '' } }),
  Link: ({ to, children, activeOptions: _activeOptions, ...rest }: { to: string; children: ReactNode; activeOptions?: unknown }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../hooks/useSecureNavItems', () => ({ useSecureNavGroups: (groups: unknown) => groups }))

import { Sidebar } from '../Sidebar'

const ADMIN = { globalRole: 'TenantAdmin', assignments: {} }
const at = (role: string) => ({ globalRole: 'StandardUser', assignments: { 'school-1': role } })

function sidebar(path: string, user: Record<string, unknown>) {
  Object.assign(state, { path, user })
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

  it('teacher: Today, Classes, Students, Calendar, Settings; a classroom lights Classes; no Level 2', () => {
    const nav = sidebar('/academics/classrooms/sec-7a', at('Teacher'))
    expect(names(nav)).toEqual(['Today', 'Classes', 'Students', 'Calendar', 'Settings'])
    expect(lit(nav)).toEqual(['Classes'])
  })

  it('accountant: Today, Payments, Student accounts, Also in Finance (Invoices, Fee structures), Settings', () => {
    const nav = sidebar('/finance/invoices/inv-1', at('Accountant'))
    expect(names(nav)).toEqual(['Today', 'Payments', 'Student accounts', 'Invoices', 'Fee structures', 'Settings'])
    const also = within(nav).getByRole('group', { name: 'Also in Finance' })
    expect(within(also).getAllByRole('link').map((a) => a.getAttribute('aria-label'))).toEqual(['Invoices', 'Fee structures'])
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
    expect(names(nav)).toEqual(['Back to Today', 'Overview', 'Students', 'Classrooms', 'Exams', 'Calendar', 'School year', 'Periods and bells', 'Grades and classes', 'Rooms'])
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
