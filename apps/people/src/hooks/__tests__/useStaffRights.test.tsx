/**
 * The owner's 16 Dec decisions, read through the real ABAC matrix
 * (packages/abac/src/permissions.ts): who adds and edits staff, who decides
 * and records leave, and who sees a colleague's confidential details.
 */
import { describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useStaffRights } from '../useStaffRights'
import { AsPersona, type Persona } from '../../__tests__/as-persona'

function rightsOf(persona: Persona, schoolId = 'school-hill') {
  const wrapper = ({ children }: { children: ReactNode }) => <AsPersona persona={persona} userId="user-me">{children}</AsPersona>
  return renderHook(() => useStaffRights(schoolId), { wrapper }).result.current
}

describe('useStaffRights', () => {
  it.each([
    ['TenantAdmin', true],
    ['Principal', true],
    ['VicePrincipal', false],
    ['Teacher', false],
    ['Accountant', false],
    ['Counselor', false],
    ['Nurse', false],
    ['Staff', false],
  ] as const)('%s: add, edit and decide leave → %s', (persona, can) => {
    const r = rightsOf(persona)
    expect(r.canAddStaff).toBe(can)
    expect(r.canEditStaff).toBe(can)
    expect(r.canDecideLeave).toBe(can)
  })

  it('gives the Principal nothing at a school where they hold no role', () => {
    const r = rightsOf('Principal', 'school-other')
    expect(r.canAddStaff).toBe(false)
    expect(r.canDecideLeave).toBe(false)
  })

  it.each([
    ['TenantAdmin', true],
    ['Principal', true],
    ['VicePrincipal', true],
    ['Teacher', false],
    ['Accountant', false],
    ['Counselor', false],
    ['Nurse', false],
    ['Staff', false],
  ] as const)('%s sees a colleague’s confidential details → %s', (persona, sees) => {
    expect(rightsOf(persona).seesConfidential({ userId: 'user-colleague' })).toBe(sees)
  })

  it('lets anyone see their own, matched by the record’s linked login, and no one by a record without one', () => {
    const r = rightsOf('Teacher')
    expect(r.seesConfidential({ userId: 'user-me' })).toBe(true)
    expect(r.seesConfidential({ userId: undefined })).toBe(false)
    expect(r.seesConfidential(undefined)).toBe(false)
  })
})
