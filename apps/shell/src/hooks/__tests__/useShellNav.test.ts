/**
 * The rail's and the sidebar's model (P-4): which level a route draws for each
 * persona, and which item it lights.
 */
import { describe, expect, it } from 'vitest'
import { shellNavActiveId, shellNavModel } from '../useShellNav'

const ADMIN = { globalRole: 'TenantAdmin', assignments: {} } as const
const at = (role: string) => ({ globalRole: 'StandardUser', assignments: { 'school-1': role } }) as never

const model = (path: string, user: Parameters<typeof shellNavModel>[1]) => shellNavModel(path, user, 'school-1')
const lit = (path: string, user: Parameters<typeof shellNavModel>[1]) => shellNavActiveId(model(path, user), path)

describe('shellNavModel', () => {
  it('Today and the Schools hub draw the persona places', () => {
    for (const path of ['/home', '/schools']) {
      expect(model(path, ADMIN as never)).toMatchObject({ kind: 'places', back: false, persona: 'admin' })
    }
  })

  it('the admin and the principal go into a module, under "‹ Today"', () => {
    expect(model('/academics/students', ADMIN as never)).toMatchObject({ kind: 'module', moduleId: 'academics', back: true })
    expect(model('/people/staff', at('Principal'))).toMatchObject({ kind: 'module', moduleId: 'people', back: true })
    expect(model('/finance', at('VicePrincipal'))).toMatchObject({ kind: 'module', moduleId: 'finance', back: true })
  })

  it('a teacher and an accountant stay on their places inside a module', () => {
    expect(model('/academics/classrooms/sec-1', at('Teacher'))).toMatchObject({ kind: 'places', persona: 'teacher' })
    expect(model('/finance/invoices', at('Accountant'))).toMatchObject({ kind: 'places', persona: 'accountant' })
  })

  it('Settings is a module for every persona', () => {
    for (const user of [ADMIN as never, at('Teacher'), at('Accountant')]) {
      expect(model('/settings/account', user)).toMatchObject({ kind: 'module', moduleId: 'settings', back: true })
    }
  })

  it('Settings reads You / This school / Organization, the activity log closing Organization (S7-11)', () => {
    const { groups } = model('/settings/account', ADMIN as never)
    expect(groups.map((g) => g.id)).toEqual(['you', 'this-school', 'organization'])
    expect(groups[2].items.at(-1)?.id).toBe('audit-trail')
  })

  it('Calendar is one of the places: Level 1 stays, Calendar lit (S7-11)', () => {
    for (const user of [ADMIN as never, at('Principal'), at('Teacher')]) {
      expect(model('/calendar', user)).toMatchObject({ kind: 'places', back: false })
      expect(lit('/calendar', user)).toBe('calendar')
    }
  })

  it('students, parents and no school keep their role home module', () => {
    expect(model('/home', at('Student'))).toMatchObject({ kind: 'module', moduleId: 'home-student', back: false, persona: null })
    expect(model('/home', at('Parent'))).toMatchObject({ kind: 'module', moduleId: 'home-parent', back: false })
    expect(model('/student-portal', at('Student'))).toMatchObject({ kind: 'module', moduleId: 'home-student', back: false })
    expect(model('/calendar', at('Student')).groups.flatMap((g) => g.items.map((i) => i.id))).toEqual(['home', 'calendar', 'settings'])
    expect(model('/calendar', at('Parent')).groups.flatMap((g) => g.items.map((i) => i.id))).toEqual(['home', 'fees', 'calendar', 'settings'])
  })
})

describe('shellNavActiveId: the lit item', () => {
  it('Level 1 lights the place that owns the path, a pushed screen its place', () => {
    expect(lit('/home', ADMIN as never)).toBe('home')
    expect(lit('/academics/classrooms', at('Teacher'))).toBe('classes')
    expect(lit('/academics/classrooms/sec-1', at('Teacher'))).toBe('classes')
    expect(lit('/academics/students/stu-1', at('Teacher'))).toBe('students')
    expect(lit('/finance/accounts/stu-1', at('Accountant'))).toBe('accounts')
    expect(lit('/finance/invoices/inv-1', at('Accountant'))).toBe('invoices')
    expect(lit('/schools', ADMIN as never)).toBeNull()
  })

  it('Level 2 lights the module place; a page linked from the Overview lights the Overview, an account record Accounts', () => {
    expect(lit('/academics/classrooms/sec-1', ADMIN as never)).toBe('classrooms')
    expect(lit('/academics/curriculum', ADMIN as never)).toBe('academics-home')
    expect(lit('/finance/credit-notes/cn-1', ADMIN as never)).toBe('student-accounts')
    expect(lit('/finance/invoices/repeats', ADMIN as never)).toBe('invoices')
    expect(lit('/finance/agreements/agr-1', ADMIN as never)).toBe('agreements')
    expect(lit('/finance/configuration/discount-rules', ADMIN as never)).toBe('fee-structures')
    expect(lit('/finance/accounts/stu-1', at('Principal'))).toBe('student-accounts')
    expect(lit('/settings/school', ADMIN as never)).toBe('school-overview')
  })
})
