import { describe, it, expect } from 'vitest'
import type { UserIdentity } from '@edforge/types'
import { isSchoolAccountant } from './school-accountant'

const user = (over: Partial<UserIdentity>): UserIdentity =>
  ({ id: 'u', email: 'e', name: 'n', globalRole: 'StandardUser', tenantId: 't', assignments: {}, ...over }) as UserIdentity

describe('isSchoolAccountant', () => {
  it('an Accountant at the school, at that school only', () => {
    expect(isSchoolAccountant(user({ assignments: { 's-1': 'Accountant' } }), 's-1')).toBe(true)
    expect(isSchoolAccountant(user({ assignments: { 's-1': 'Accountant' } }), 's-2')).toBe(false)
  })
  it('never a TenantAdmin, a leader, a teacher, or no one', () => {
    expect(isSchoolAccountant(user({ globalRole: 'TenantAdmin', assignments: { 's-1': 'Accountant' } }), 's-1')).toBe(false)
    expect(isSchoolAccountant(user({ assignments: { 's-1': 'Principal' } }), 's-1')).toBe(false)
    expect(isSchoolAccountant(user({ assignments: { 's-1': 'Teacher' } }), 's-1')).toBe(false)
    expect(isSchoolAccountant(null, 's-1')).toBe(false)
    expect(isSchoolAccountant(user({ assignments: { 's-1': 'Accountant' } }), null)).toBe(false)
  })
})
