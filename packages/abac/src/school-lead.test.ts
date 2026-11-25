import { describe, it, expect } from 'vitest'
import type { UserIdentity } from '@edforge/types'
import { isSchoolLead } from './school-lead'

const user = (over: Partial<UserIdentity>): UserIdentity =>
  ({ id: 'u', email: 'e', name: 'n', globalRole: 'StandardUser', tenantId: 't', assignments: {}, ...over }) as UserIdentity

describe('isSchoolLead', () => {
  it('a TenantAdmin leads every school', () => {
    expect(isSchoolLead(user({ globalRole: 'TenantAdmin' }), 's-1')).toBe(true)
  })
  it('a Principal or VicePrincipal leads their school only', () => {
    expect(isSchoolLead(user({ assignments: { 's-1': 'Principal' } }), 's-1')).toBe(true)
    expect(isSchoolLead(user({ assignments: { 's-1': 'VicePrincipal' } }), 's-1')).toBe(true)
    expect(isSchoolLead(user({ assignments: { 's-1': 'Principal' } }), 's-2')).toBe(false)
  })
  it('an Accountant or Teacher does not, unless they also hold a lead role there', () => {
    expect(isSchoolLead(user({ assignments: { 's-1': 'Accountant' } }), 's-1')).toBe(false)
    expect(isSchoolLead(user({ assignments: { 's-1': 'Teacher' } }), 's-1')).toBe(false)
    expect(isSchoolLead(user({ assignments: { 's-1': 'Teacher' }, schoolRoles: { 's-1': ['Teacher', 'VicePrincipal'] } }), 's-1')).toBe(true)
    expect(isSchoolLead(null, 's-1')).toBe(false)
  })
})
