import { describe, it, expect } from 'vitest'
import type { UserIdentity } from '@edforge/types'
import { isConcessionApprover } from '../concession-approver'

const user = (over: Partial<UserIdentity>): UserIdentity =>
  ({ id: 'u', email: 'e', name: 'n', globalRole: 'StandardUser', tenantId: 't', assignments: {}, ...over }) as UserIdentity

describe('isConcessionApprover', () => {
  it('a TenantAdmin approves anywhere', () => {
    expect(isConcessionApprover(user({ globalRole: 'TenantAdmin' }), 's-1')).toBe(true)
  })
  it('a Principal approves at their school only', () => {
    const p = user({ assignments: { 's-1': 'Principal' } })
    expect(isConcessionApprover(p, 's-1')).toBe(true)
    expect(isConcessionApprover(p, 's-2')).toBe(false)
  })
  it('any of the roles held at the school counts', () => {
    expect(isConcessionApprover(user({ assignments: { 's-1': 'Accountant' }, schoolRoles: { 's-1': ['Accountant', 'Principal'] } }), 's-1')).toBe(true)
  })
  it('the primary role counts even when schoolRoles omits it', () => {
    expect(isConcessionApprover(user({ assignments: { 's-1': 'Principal' }, schoolRoles: { 's-1': ['Accountant'] } }), 's-1')).toBe(true)
  })
  it('an Accountant or VicePrincipal does not; nor does no user', () => {
    expect(isConcessionApprover(user({ assignments: { 's-1': 'Accountant' } }), 's-1')).toBe(false)
    expect(isConcessionApprover(user({ assignments: { 's-1': 'VicePrincipal' } }), 's-1')).toBe(false)
    expect(isConcessionApprover(null, 's-1')).toBe(false)
  })
})
