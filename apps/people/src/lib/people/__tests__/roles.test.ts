import { describe, expect, it } from 'vitest'
import { addableRoles, heldRoles, leadsAndKeepsAccounts } from '..'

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
