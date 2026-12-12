/**
 * Academics › Setup › School setup (SET-B1, after #717 SY-01): shown only to
 * people who can change the school's schedule (`scheduling:edit`:
 * TenantAdmin, Principal, VicePrincipal), with the real role map. No rollout
 * flag gates it (DC-4, S2-11).
 */
import { createElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { UserIdentity } from '@edforge/types'

const session = vi.hoisted(() => ({ user: null as UserIdentity | null }))
vi.mock('../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: session.user }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-hill' }) }))

import { ABACContext } from '@edforge/abac'
import { SIDEBAR_MODULES } from '../../config/sidebar-modules'
import { useSecureNavItems } from '../useSecureNavItems'

const setup = SIDEBAR_MODULES.academics.groups.find((g) => g.id === 'setup')!
const hub = setup.items.find((i) => i.id === 'academics-setup')!

const person = (role: string, globalRole = 'StandardUser'): UserIdentity =>
  ({ id: role, email: `${role}@school.example`, name: role, tenantId: 't', globalRole, assignments: globalRole === 'TenantAdmin' ? {} : { 'school-hill': role } }) as UserIdentity

function visible(user: UserIdentity, item = hub): boolean {
  session.user = user
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, createElement(ABACContext.Provider, { value: { user, activeSchoolId: 'school-hill' } }, children))
  return renderHook(() => useSecureNavItems([item]), { wrapper }).result.current.length === 1
}

describe('School setup nav item (SET-B1)', () => {
  it('is the one entry of Academics › Setup and links to the hub', () => {
    expect(setup.items).toHaveLength(1)
    expect(hub).toMatchObject({ label: 'School setup', href: '/academics/setup', permission: { action: 'edit', resource: 'scheduling' } })
    expect(hub).not.toHaveProperty('requiresCalendarFlag')
  })

  it('shows to those who can change the schedule', () => {
    expect(visible(person('TenantAdmin', 'TenantAdmin'))).toBe(true)
    expect(visible(person('Principal'))).toBe(true)
    expect(visible(person('VicePrincipal'))).toBe(true)
  })

  it('stays hidden from teachers, accountants and parents', () => {
    expect(visible(person('Teacher'))).toBe(false)
    expect(visible(person('Accountant'))).toBe(false)
    expect(visible(person('Parent'))).toBe(false)
  })
})
