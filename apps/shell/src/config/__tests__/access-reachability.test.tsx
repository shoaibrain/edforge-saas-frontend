/**
 * No one loses access when Users & access and Roles & permissions move from
 * People › Access to Settings › Organization (S2-14, R4-2). For every role the
 * e2e suite signs in as (TenantAdmin and each school role), the entries are
 * shown in the new place to exactly the people the old People › Access group
 * showed them to, and on the phone account sheet the same way. Both pages also
 * open only for those people (GET /users and `manage settings` answer an
 * organization admin only), so the entry and the page agree.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import type * as Abac from '@edforge/abac'
import { can } from '@edforge/abac'
import { accountSheetGroups, getModuleConfig, type NavItem } from '../sidebar-modules'
import { phonePersona } from '../../lib/phone-persona'

const SCHOOL = 'school-sm'
const state = vi.hoisted(() => ({ user: null as unknown }))
vi.mock('../../stores/auth.store', () => ({ useAuthStore: (select: (s: { user: unknown }) => unknown) => select({ user: state.user }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (select: (s: { activeSchoolId: string }) => unknown) => select({ activeSchoolId: SCHOOL }) }))
vi.mock('@edforge/abac', async (importOriginal) => {
  const real = await importOriginal<typeof Abac>()
  return { ...real, usePermissionCheck: () => (ctx: Parameters<typeof real.can>[1]) => real.can(state.user as UserIdentity, ctx) }
})

import { useSecureNavGroups } from '../../hooks/useSecureNavItems'

const SCHOOL_ROLES: SchoolRole[] = ['Principal', 'VicePrincipal', 'Teacher', 'Accountant', 'Staff', 'Counselor', 'Nurse']
const ROLES = ['TenantAdmin', ...SCHOOL_ROLES] as const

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

/** The People › Access group as it stood before S2-14. */
const OLD_ACCESS: NavItem[] = [
  { id: 'users-access', label: 'Users & access', href: '/people/access', tenantRoles: ['TenantAdmin'] },
  { id: 'rbac-security', label: 'Roles & permissions', href: '/people/roles', tenantRoles: ['TenantAdmin'] },
] as NavItem[]
const IDS = ['users-access', 'rbac-security']

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
const visibleIds = (groups: Parameters<typeof useSecureNavGroups>[0]) =>
  renderHook(() => useSecureNavGroups(groups), { wrapper }).result.current.flatMap((g) => g.items.map((i) => i.id)).filter((id) => IDS.includes(id))

beforeEach(() => {
  state.user = null
})

describe('Users & access and Roles reachability (S2-14)', () => {
  it.each(ROLES)('%s: the Settings entries show exactly where the People entries did', (role) => {
    state.user = userFor(role)
    const before = visibleIds([{ id: 'access', items: OLD_ACCESS }])
    const after = visibleIds(getModuleConfig('settings').groups)
    // Roles is no longer its own entry: it is a tab of People & access (edforge#1884), so it stays reachable through the same entry.
    expect(after).toEqual(before.filter((id) => id !== 'rbac-security'))
    expect(visibleIds(getModuleConfig('people').groups)).toEqual([])
  })

  it.each(ROLES)('%s: the account sheet links them only where the page opens', (role) => {
    const user = userFor(role)
    state.user = user
    const sheet = visibleIds(accountSheetGroups(phonePersona(user, SCHOOL)))
    const opensRoles = can(user, { action: 'manage', resource: 'settings', schoolId: SCHOOL })
    const opensAccess = user.globalRole === 'TenantAdmin'
    expect(sheet).toEqual(opensAccess && opensRoles ? ['users-access'] : [])
  })

  it('only an organization admin opened either page before, so no one needed a This school entry', () => {
    for (const role of SCHOOL_ROLES) expect(can(userFor(role), { action: 'manage', resource: 'settings', schoolId: SCHOOL })).toBe(false)
    expect(can(userFor('TenantAdmin'), { action: 'manage', resource: 'settings', schoolId: SCHOOL })).toBe(true)
  })
})
