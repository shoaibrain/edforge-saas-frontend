/**
 * The trimmed module sidebars (S2-15, P-4 sidebars board): Academics is
 * Overview · Students · Classrooms · Exams · Calendar with Setup; Finance is
 * Overview · Invoices · Student accounts · Payments with Setup; People is
 * Overview · Staff · Leave. Curriculum, Agreements, Credit notes, Fees billed
 * twice and staff attendance open from links, not the sidebar. The snapshot
 * holds what each role the e2e suite signs in as sees; the lit-item cases say
 * that a pushed screen lights its place and a page reached by a link lights
 * the module's Overview.
 */
import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import type * as Abac from '@edforge/abac'
import { getModuleConfig } from '../sidebar-modules'

const SCHOOL = 'school-sm'
const state = vi.hoisted(() => ({ user: null as unknown }))
vi.mock('../../stores/auth.store', () => ({ useAuthStore: (select: (s: { user: unknown }) => unknown) => select({ user: state.user }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (select: (s: { activeSchoolId: string }) => unknown) => select({ activeSchoolId: SCHOOL }) }))
vi.mock('@edforge/abac', async (importOriginal) => {
  const real = await importOriginal<typeof Abac>()
  return { ...real, usePermissionCheck: () => (ctx: Parameters<typeof real.can>[1]) => real.can(state.user as UserIdentity, ctx) }
})

import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { activeNavItemId } from '../../hooks/useSidebarModule'

const SCHOOL_ROLES: SchoolRole[] = ['Principal', 'VicePrincipal', 'Teacher', 'Accountant', 'Staff', 'Counselor', 'Nurse']
const ROLES = ['TenantAdmin', ...SCHOOL_ROLES] as const
const MODULES = ['academics', 'finance', 'people'] as const

function userFor(role: (typeof ROLES)[number]): UserIdentity {
  const admin = role === 'TenantAdmin'
  return {
    id: `u-${role}`,
    name: role,
    email: `${role}@example.edu`,
    tenantId: 't',
    globalRole: admin ? 'TenantAdmin' : 'StandardUser',
    assignments: { [SCHOOL]: admin ? 'Principal' : role },
  } as UserIdentity
}

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>

function sidebarFor(role: (typeof ROLES)[number], module: (typeof MODULES)[number]): string[] {
  state.user = userFor(role)
  const groups = renderHook(() => useSecureNavGroups(getModuleConfig(module).groups), { wrapper }).result.current
  return groups.map((g) => `${g.label ?? '—'}: ${g.items.map((i) => i.label).join(' · ')}`)
}

describe('module sidebars (S2-15)', () => {
  it('lists the places of each module in the board order', () => {
    const labels = (module: (typeof MODULES)[number]) => getModuleConfig(module).groups.map((g) => [g.label ?? '', g.items.map((i) => i.label)])
    expect(labels('academics')).toEqual([
      ['', ['Overview', 'Students', 'Classrooms', 'Exams', 'Calendar']],
      ['Setup', ['School setup']],
    ])
    expect(labels('finance')).toEqual([
      ['', ['Overview', 'Invoices', 'Student accounts', 'Payments', 'Agreements']],
      ['Setup', ['Fee structures', 'Discount rules']],
    ])
    expect(labels('people')).toEqual([['', ['Overview', 'Staff', 'Leave']]])
  })

  it.each(ROLES)('offers Leave to %s only as a leader or office staff', (role) => {
    const theirs = ['TenantAdmin', 'Principal', 'VicePrincipal', 'Staff']
    expect(sidebarFor(role, 'people').join().includes('Leave')).toBe(theirs.includes(role))
  })

  it.each(ROLES)('what %s sees in each module sidebar', (role) => {
    expect(Object.fromEntries(MODULES.map((m) => [m, sidebarFor(role, m)]))).toMatchSnapshot()
  })
})

describe('the lit sidebar item (S2-15)', () => {
  const lit = (module: (typeof MODULES)[number], path: string) => activeNavItemId(path, '', getModuleConfig(module).groups)

  it('lights the place itself and a screen pushed from it', () => {
    expect(lit('academics', '/academics/students')).toBe('students')
    expect(lit('academics', '/academics/students/stu-1')).toBe('students')
    expect(lit('academics', '/academics/exams/mid/edit')).toBe('exams')
    expect(lit('finance', '/finance/invoices/inv-1')).toBe('invoices')
    expect(lit('people', '/people/staff/st-1')).toBe('staff-directory')
    expect(lit('academics', '/academics/setup/rooms')).toBe('academics-setup')
  })

  it('lights Overview for a page reached by a link from the Overview', () => {
    expect(lit('academics', '/academics/curriculum')).toBe('academics-home')
    expect(lit('academics', '/academics/curriculum/course-1')).toBe('academics-home')
    expect(lit('finance', '/finance/credit-notes')).toBe('finance-home')
    expect(lit('finance', '/finance/credit-notes/cn-1')).toBe('finance-home')
  })

  it('lights Agreements for an agreement, a place of its own (Round 4, C-08)', () => {
    expect(lit('finance', '/finance/agreements')).toBe('agreements')
    expect(lit('finance', '/finance/agreements/ag-1')).toBe('agreements')
    expect(lit('finance', '/finance/credit-notes')).toBe('finance-home')
    expect(lit('people', '/people/attendance')).toBe('people-home')
  })

  it('lights Invoices for Fees billed twice, which opens from the Invoices menu', () => {
    expect(lit('finance', '/finance/invoices/repeats')).toBe('invoices')
  })

  it('lights Overview on the module root', () => {
    expect(lit('academics', '/academics')).toBe('academics-home')
    expect(lit('finance', '/finance')).toBe('finance-home')
    expect(lit('people', '/people')).toBe('people-home')
  })
})

describe('Home is Today for staff (S9-06)', () => {
  it("names the staff home module Today, so the tab reads Today · EdForge, and every module's way back says Today", () => {
    expect(getModuleConfig('home').title).toBe('Today')
    const backs = (['academics', 'finance', 'people', 'settings'] as const).map((m) => getModuleConfig(m).backTo)
    for (const back of backs) expect(back).toEqual({ path: '/home', label: 'Back to Today' })
  })

  it('students and parents keep their portal home', () => {
    expect(getModuleConfig('home-student').title).toBe('My Portal')
    expect(getModuleConfig('home-parent').title).toBe('Family Portal')
  })
})
