/**
 * A nav item limited to tenant admins can also open to a school role: the
 * audit trail shows for a tenant admin or a principal, and no one else.
 */
import { createElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ClipboardList, History } from 'lucide-react'

const session = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }))
vi.mock('../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: session.user }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-hill' }) }))
vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true, useCalendarFlag: () => false }))

import { useSecureNavItems } from '../useSecureNavItems'

/** The shell loads the school configuration under this key; nav items that need a school feature read it. */
function wrapperWith(config?: unknown) {
  const client = new QueryClient()
  if (config) client.setQueryData(['schoolConfiguration', 'school-hill'], config)
  return ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
}

const item = { id: 'audit-trail', label: 'Audit trail', icon: History, href: '/settings/audit', tenantRoles: ['TenantAdmin' as const], schoolRoles: ['Principal' as const] }
const visibleTo = (user: Record<string, unknown>) => {
  session.user = user
  return renderHook(() => useSecureNavItems([item]), { wrapper: wrapperWith() }).result.current.length === 1
}

describe('nav items open to a school role', () => {
  it('shows to a tenant admin and to a principal at any school, not to a teacher', () => {
    expect(visibleTo({ id: 'a', globalRole: 'TenantAdmin', assignments: {} })).toBe(true)
    expect(visibleTo({ id: 'p', globalRole: 'TenantUser', assignments: { 'school-lake': 'Principal' } })).toBe(true)
    expect(visibleTo({ id: 'v', globalRole: 'TenantUser', assignments: { 'school-hill': 'Teacher' }, schoolRoles: { 'school-hill': ['Teacher', 'Principal'] } })).toBe(true)
    expect(visibleTo({ id: 't', globalRole: 'TenantUser', assignments: { 'school-hill': 'Teacher' } })).toBe(false)
  })

  it('keeps an item without school roles to its tenant roles', () => {
    session.user = { id: 'p', globalRole: 'TenantUser', assignments: { 'school-hill': 'Principal' } }
    const { result } = renderHook(() => useSecureNavItems([{ ...item, schoolRoles: undefined }]), { wrapper: wrapperWith() })
    expect(result.current).toHaveLength(0)
  })

  it('shows an item that needs a school feature only while the active school has it on', () => {
    session.user = { id: 'a', globalRole: 'TenantAdmin', assignments: {} }
    const attendance = { id: 'people-attendance', label: 'Attendance', icon: ClipboardList, href: '/people/attendance', requiresSchoolFeature: 'staffAttendance' as const }
    expect(renderHook(() => useSecureNavItems([attendance]), { wrapper: wrapperWith({ features: { staffAttendance: true } }) }).result.current).toHaveLength(1)
    expect(renderHook(() => useSecureNavItems([attendance]), { wrapper: wrapperWith({ features: { attendance: true } }) }).result.current).toHaveLength(0)
    expect(renderHook(() => useSecureNavItems([attendance]), { wrapper: wrapperWith() }).result.current).toHaveLength(0)
  })
})
