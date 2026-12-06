import { describe, expect, it } from 'vitest'
import { SIGN_IN_ROLES, addableRoles, heldRoles, leadsAndKeepsAccounts, rolesAt } from '..'

const grant = (role: string, source: string) => ({ role, source, grantedBy: 'admin-1', grantedAt: '2026-11-01T00:00:00.000Z' }) as never

describe('roles at a school', () => {
  it('lists every role, most senior first, with where each comes from', () => {
    const held = heldRoles({
      role: 'Principal',
      roles: ['Teacher', 'Accountant', 'Principal'],
      grants: [grant('Teacher', 'admin'), grant('Principal', 'staff'), grant('Accountant', 'admin'), grant('Teacher', 'staff')],
    })
    expect(held).toEqual([
      { role: 'Principal', sources: ['staff'] },
      { role: 'Teacher', sources: ['staff', 'admin'] },
      { role: 'Accountant', sources: ['admin'] },
    ])
  })

  it('reads a row without a roles list as its one role, and no row as no roles', () => {
    expect(heldRoles({ role: 'Teacher' })).toEqual([{ role: 'Teacher', sources: [] }])
    expect(heldRoles(undefined)).toEqual([])
  })

  it('offers only the sign-in roles not held yet', () => {
    expect(addableRoles(['Principal', 'Teacher'])).toEqual(['VicePrincipal', 'Accountant', 'Staff', 'Counselor', 'Nurse'])
  })

  it('flags one person as both Principal and Accountant, and no other pair', () => {
    expect(leadsAndKeepsAccounts(['Principal', 'Teacher', 'Accountant'])).toBe(true)
    expect(leadsAndKeepsAccounts(['VicePrincipal', 'Accountant'])).toBe(false)
    expect(leadsAndKeepsAccounts(['Principal', 'Teacher'])).toBe(false)
  })
})

describe('rolesAt (S3-19): one reading for the profile card and the phone sign-in screen', () => {
  const data = {
    schoolRoles: [
      { schoolId: 'sch-1', role: 'Teacher', roles: ['Accountant', 'Teacher'], grants: [grant('Teacher', 'staff')] },
      { schoolId: 'sch-2', role: 'Principal', roles: ['Principal'] },
    ],
  } as never

  it('reads the roles held at this school, most senior first, and what is left to add', () => {
    const at = rolesAt(data, 'sch-1')
    expect(at.names).toEqual(heldRoles({ role: 'Teacher', roles: ['Accountant', 'Teacher'] } as never).map((h) => h.role))
    expect(at.held.find((h) => h.role === 'Teacher')?.sources).toEqual(['staff'])
    expect(at.addable).toEqual(addableRoles(at.names))
    expect(at.addable).not.toContain('Teacher')
  })

  it('holds nothing at a school without a row, before the read, or without a school', () => {
    for (const at of [rolesAt(data, 'sch-9'), rolesAt(undefined, 'sch-1'), rolesAt(data, null)]) {
      expect(at.held).toEqual([])
      expect(at.addable).toEqual([...SIGN_IN_ROLES])
    }
  })
})
