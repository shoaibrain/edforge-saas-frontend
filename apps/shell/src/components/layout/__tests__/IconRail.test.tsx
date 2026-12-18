/**
 * The tablet shell with a pointer (P-4, S7-02): from 768 to 1023 px the shell
 * draws the top bar and the 68 px icon rail with the persona's places; from 1024 px the
 * sidebar. Every rail target is 48 px (≥ 44). Inside a module the admin's
 * rail goes back to Today and lists the module's places.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setTablet } from '../../../../../../test-utils/phone'

const state = vi.hoisted(() => ({ path: '/home', user: null as Record<string, unknown> | null, hidden: [] as string[], counts: {} as Record<string, number> }))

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
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1', isSchoolTransitioning: false }),
}))
vi.mock('../../../hooks/useSecureNavItems', () => ({
  useSecureNavGroups: (groups: Array<{ items: Array<{ id: string }> }>) =>
    groups.map((g) => ({ ...g, items: g.items.filter((i) => !state.hidden.includes(i.id)) })).filter((g) => g.items.length > 0),
}))
vi.mock('../../../hooks/useFocusManagement', () => ({ useRouteFocus: () => undefined, useRouteAnnouncement: () => undefined }))
vi.mock('../../../hooks/usePhoneChrome', () => ({ usePhoneChrome: () => null }))
vi.mock('../../../hooks/useTextEntryFocused', () => ({ useTextEntryFocused: () => false }))
vi.mock('../../../lib/app-modules', () => ({ preloadAppModules: () => undefined, shouldPreloadOnIdle: () => false }))
vi.mock('../AppStartLoader', () => ({ endAppStart: () => undefined }))
vi.mock('../SchoolTransitionOverlay', () => ({ SchoolTransitionOverlay: () => null }))
vi.mock('../SignOutGuard', () => ({ SignOutGuard: () => null }))
vi.mock('../TopBar', () => ({ TopBar: ({ kind }: { kind: string }) => <header data-kind={kind} /> }))
vi.mock('../Dock', () => ({ Dock: () => null }))
vi.mock('../SchoolSwitcher', () => ({ SchoolSwitcher: () => null }))
vi.mock('../UserMenu', () => ({ UserMenu: () => null }))
vi.mock('../../../hooks/useTouchWide', () => ({ useTouchWide: () => false }))
vi.mock('../Sidebar', () => ({ Sidebar: () => <aside data-shell-sidebar="" /> }))

import { AppShell } from '../AppShell'

const ADMIN = { userId: 'u-1', name: 'Asha Admin', globalRole: 'TenantAdmin', assignments: {} }
const TEACHER = { userId: 'u-2', name: 'Tara Teacher', globalRole: 'StandardUser', assignments: { 'school-1': 'Teacher' } }
const ACCOUNTANT = { userId: 'u-3', name: 'Anu Accountant', globalRole: 'StandardUser', assignments: { 'school-1': 'Accountant' } }
const PRINCIPAL = { userId: 'u-4', name: 'Prem Principal', globalRole: 'StandardUser', assignments: { 'school-1': 'Principal' } }

function shell(path: string, user: Record<string, unknown>, counts: Record<string, number> = {}) {
  Object.assign(state, { path, user, hidden: [], counts })
  return render(
    <AppShell>
      <p>page</p>
    </AppShell>,
  )
}

const rail = () => screen.getByRole('navigation', { name: 'Sidebar navigation' })
const names = () => within(rail()).getAllByRole('link').map((a) => a.getAttribute('aria-label'))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(() => resetViewport())

describe.each([820, 1023])('tablet shell at %i px', (width) => {
  it('draws the top bar and the icon rail, never the sidebar', () => {
    setTablet({ width })
    shell('/home', ADMIN)
    expect(document.querySelector('header')).toHaveAttribute('data-kind', 'wide')
    expect(document.querySelector('[data-shell-rail]')).not.toBeNull()
    expect(document.querySelector('[data-shell-sidebar]')).toBeNull()
  })

  it('an admin: Today, Academics, People, Finance, then Calendar and Settings; Today lit; 48 px targets', () => {
    setTablet({ width })
    shell('/home', ADMIN)
    expect(names()).toEqual(['Today', 'Academics', 'People', 'Finance', 'Calendar', 'Settings'])
    expect(within(rail()).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
    for (const link of within(rail()).getAllByRole('link')) expect(link).toHaveClass('h-12', 'w-12')
  })

  it('a principal has no Finance place; a teacher Today, Classrooms, Students; an accountant Also in Finance, Calendar and Settings', () => {
    setTablet({ width })
    const { unmount } = shell('/home', PRINCIPAL)
    expect(names()).toEqual(['Today', 'Academics', 'People', 'Calendar', 'Settings'])
    unmount()
    const teacher = shell('/academics/classrooms/sec-7a', TEACHER)
    expect(names()).toEqual(['Today', 'Classrooms', 'Students', 'Calendar', 'Settings'])
    expect(within(rail()).getByRole('link', { name: 'Classrooms' })).toHaveAttribute('aria-current', 'page')
    teacher.unmount()
    shell('/finance/accounts', ACCOUNTANT)
    expect(names()).toEqual(['Today', 'Payments', 'Invoices', 'Student accounts', 'Agreements', 'Fee structures', 'Calendar', 'Settings'])
    expect(within(rail()).getByRole('link', { name: 'Student accounts' })).toHaveAttribute('aria-current', 'page')
  })

  it("inside Academics an admin's rail goes back to Today and lists the module's places, Setup below a rule", () => {
    setTablet({ width })
    shell('/academics/classrooms/sec-7a', ADMIN)
    expect(within(rail()).getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/home')
    expect(names()).toEqual([
      'Back to Today',
      'Overview',
      'Students',
      'Classrooms',
      'Exams',
      'Calendar',
      'School setup',
    ])
    expect(within(rail()).getByRole('link', { name: 'Classrooms' })).toHaveAttribute('aria-current', 'page')
  })

  it("a badge is the module's lead count at the icon's corner, named in the link; unknown draws none (S7-09)", () => {
    setTablet({ width })
    shell('/home', ADMIN, { classesNotMarked: 6, examsToPublish: 2 })
    const badged = Array.from(rail().querySelectorAll('[data-rail-badge]')).map((b) => [b.closest('a')!.getAttribute('data-rail-item'), b.textContent])
    expect(badged).toEqual([['academics', '6']])
    expect(within(rail()).getByRole('link', { name: 'Academics, 6 need you' })).toBeInTheDocument()
  })
})

it('from 1024 px the shell draws the sidebar instead of the rail', () => {
  setDesktop({ width: 1024 })
  shell('/home', ADMIN)
  expect(document.querySelector('[data-shell-sidebar]')).not.toBeNull()
  expect(document.querySelector('[data-shell-rail]')).toBeNull()
})
