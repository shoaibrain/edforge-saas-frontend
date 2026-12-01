/**
 * Academics › Setup › School year (#717 SY-01): shown only while calendarHomes
 * is on, and then only to people who can change the school's schedule
 * (`scheduling:edit`: TenantAdmin, Principal, VicePrincipal), with the real
 * role map.
 */
import { createElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { UserIdentity } from '@edforge/types'
import type * as Abac from '@edforge/abac'

const session = vi.hoisted(() => ({ user: null as UserIdentity | null, homes: true }))
vi.mock('../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: session.user }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-hill' }) }))
vi.mock('@edforge/abac', async (original) => ({ ...(await original<typeof Abac>()), useCalendarFlag: () => session.homes }))

import { ABACContext } from '@edforge/abac'
import { SIDEBAR_MODULES } from '../../config/sidebar-modules'
import { useSecureNavItems } from '../useSecureNavItems'

const setup = SIDEBAR_MODULES.academics.groups.find((g) => g.id === 'setup')!
const year = setup.items.find((i) => i.id === 'academics-year')!
const periods = setup.items.find((i) => i.id === 'academics-periods')!

const person = (role: string, globalRole = 'StandardUser'): UserIdentity =>
  ({ id: role, email: `${role}@school.example`, name: role, tenantId: 't', globalRole, assignments: globalRole === 'TenantAdmin' ? {} : { 'school-hill': role } }) as UserIdentity

function visible(user: UserIdentity, homes = true, item = year): boolean {
  session.user = user
  session.homes = homes
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, createElement(ABACContext.Provider, { value: { user, activeSchoolId: 'school-hill' } }, children))
  return renderHook(() => useSecureNavItems([item]), { wrapper }).result.current.length === 1
}

describe('School year nav item', () => {
  it('links to the planner from Academics › Setup', () => {
    expect(year).toMatchObject({ label: 'School year', href: '/academics/setup/year', permission: { action: 'edit', resource: 'scheduling' } })
    expect(setup.items[0].id).toBe('academics-year')
  })

  it('shows to those who can change the schedule while calendarHomes is on', () => {
    expect(visible(person('TenantAdmin', 'TenantAdmin'))).toBe(true)
    expect(visible(person('Principal'))).toBe(true)
    expect(visible(person('VicePrincipal'))).toBe(true)
  })

  it('stays hidden from teachers, accountants and parents', () => {
    expect(visible(person('Teacher'))).toBe(false)
    expect(visible(person('Accountant'))).toBe(false)
    expect(visible(person('Parent'))).toBe(false)
  })

  it('stays hidden from everyone while calendarHomes is off', () => {
    expect(visible(person('TenantAdmin', 'TenantAdmin'), false)).toBe(false)
    expect(visible(person('Principal'), false)).toBe(false)
  })
})

describe('Periods and bells nav item (#717 PD-01)', () => {
  it('follows School year in Academics › Setup', () => {
    expect(periods).toMatchObject({ label: 'Periods and bells', href: '/academics/setup/periods', permission: { action: 'edit', resource: 'scheduling' }, requiresCalendarFlag: 'calendarHomes' })
    expect(setup.items[1].id).toBe('academics-periods')
  })

  it('shows to those who can change the schedule while calendarHomes is on', () => {
    expect(visible(person('TenantAdmin', 'TenantAdmin'), true, periods)).toBe(true)
    expect(visible(person('Principal'), true, periods)).toBe(true)
    expect(visible(person('VicePrincipal'), true, periods)).toBe(true)
  })

  it('stays hidden from teachers, accountants and parents, and from everyone while calendarHomes is off', () => {
    expect(visible(person('Teacher'), true, periods)).toBe(false)
    expect(visible(person('Accountant'), true, periods)).toBe(false)
    expect(visible(person('Parent'), true, periods)).toBe(false)
    expect(visible(person('TenantAdmin', 'TenantAdmin'), false, periods)).toBe(false)
  })
})
