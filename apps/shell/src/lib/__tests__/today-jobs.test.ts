import { describe, expect, it } from 'vitest'
import type { UserIdentity } from '@edforge/types'
import { mayTeach, rolesAt, todayJobs, type JobChecks } from '../today-jobs'

const S = 'school-1'
const user = (over: Partial<UserIdentity>): UserIdentity =>
  ({ id: 'u', email: 'u@x', name: 'U', tenantId: 't', globalRole: 'StandardUser', assignments: {}, ...over }) as UserIdentity

/** A check that grants exactly the listed `action:resource` pairs. */
const grants = (...pairs: string[]): JobChecks['can'] => (action, resource) => pairs.includes(`${action}:${resource}`)

describe('todayJobs: the jobs a person does at the active school', () => {
  it('an organization admin leads, sees the money and the staff', () => {
    const admin = user({ globalRole: 'TenantAdmin', assignments: { [S]: 'Principal' } })
    expect(todayJobs(admin, S, { can: grants('view:billing', 'edit:staff'), teaches: 'unknown' })).toEqual(['lead', 'money', 'staff'])
  })

  it('a principal who also teaches gets the school and their own classes', () => {
    const pt = user({ assignments: { [S]: 'Principal' }, schoolRoles: { [S]: ['Principal', 'Teacher'] } })
    expect(todayJobs(pt, S, { can: grants('view:billing', 'edit:staff'), teaches: true })).toEqual(['lead', 'teach', 'money', 'staff'])
  })

  it('a principal who teaches nothing has no teach job, even holding Teacher', () => {
    const pt = user({ assignments: { [S]: 'Principal' }, schoolRoles: { [S]: ['Principal', 'Teacher'] } })
    expect(todayJobs(pt, S, { can: grants(), teaches: false })).toEqual(['lead'])
  })

  it('an accountant gets the money only', () => {
    const acc = user({ assignments: { [S]: 'Accountant' } })
    expect(todayJobs(acc, S, { can: grants('view:billing'), teaches: 'unknown' })).toEqual(['money'])
  })

  it('a teacher gets their classes once it is known they teach', () => {
    const t = user({ assignments: { [S]: 'Teacher' } })
    expect(todayJobs(t, S, { can: grants(), teaches: true })).toEqual(['teach'])
    expect(todayJobs(t, S, { can: grants(), teaches: 'unknown' })).toEqual([])
  })

  it('reads the active school only', () => {
    const p = user({ assignments: { [S]: 'Principal', 'school-2': 'Teacher' } })
    expect(todayJobs(p, 'school-2', { can: grants(), teaches: true })).toEqual(['teach'])
    expect(todayJobs(p, S, { can: grants(), teaches: false })).toEqual(['lead'])
  })

  it('students, parents and no school have no Today jobs', () => {
    expect(todayJobs(user({ assignments: { [S]: 'Parent' } }), S, { can: grants('view:billing'), teaches: true })).toEqual([])
    expect(todayJobs(user({ assignments: { [S]: 'Student' } }), S, { can: grants(), teaches: true })).toEqual([])
    expect(todayJobs(user({ assignments: { [S]: 'Principal' } }), null, { can: grants(), teaches: true })).toEqual([])
    expect(todayJobs(null, S, { can: grants(), teaches: true })).toEqual([])
  })
})

describe('rolesAt and mayTeach', () => {
  it('unions the primary role with every role the server listed', () => {
    const pt = user({ assignments: { [S]: 'Principal' }, schoolRoles: { [S]: ['Teacher'] } })
    expect(rolesAt(pt, S).sort()).toEqual(['Principal', 'Teacher'])
    expect(mayTeach(pt, S)).toBe(true)
    expect(mayTeach(user({ globalRole: 'TenantAdmin', assignments: { [S]: 'Principal' } }), S)).toBe(false)
  })
})
