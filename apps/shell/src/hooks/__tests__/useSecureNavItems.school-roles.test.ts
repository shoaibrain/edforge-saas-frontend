/**
 * A nav item limited to tenant admins can also open to a school role: the
 * audit trail shows for a tenant admin or a principal, and no one else.
 */
import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { History } from 'lucide-react'

const session = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }))
vi.mock('../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: session.user }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-hill' }) }))
vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true }))

import { useSecureNavItems } from '../useSecureNavItems'

const item = { id: 'audit-trail', label: 'Audit trail', icon: History, href: '/settings/audit', tenantRoles: ['TenantAdmin' as const], schoolRoles: ['Principal' as const] }
const visibleTo = (user: Record<string, unknown>) => {
  session.user = user
  return renderHook(() => useSecureNavItems([item])).result.current.length === 1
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
    const { result } = renderHook(() => useSecureNavItems([{ ...item, schoolRoles: undefined }]))
    expect(result.current).toHaveLength(0)
  })
})
