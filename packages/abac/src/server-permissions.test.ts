import type { SchoolRole } from '@edforge/types'
import rolesDefaults from './__fixtures__/roles-defaults.json'
import { ROLE_PERMISSIONS, type Action, type Resource } from './permissions'
import { SERVER_RULES, patternGrants, serverDecides } from './server-permissions'

/**
 * `__fixtures__/roles-defaults.json` is the body of GET /roles/defaults
 * (identity DEFAULT_ROLE_PERMISSIONS). ROLE_PERMISSIONS is what the UI uses
 * while /users/me/permissions is loading or failed, so for every pair the
 * server decides it must say what the server says.
 */

const serverDefaults = new Map(rolesDefaults.roles.map(({ role, permissions }) => [role as SchoolRole, permissions]))

function drift(): string[] {
  const out: string[] = []
  for (const [role, defaults] of serverDefaults) {
    for (const [resource, rule] of Object.entries(SERVER_RULES) as [Resource, NonNullable<(typeof SERVER_RULES)[Resource]>][]) {
      for (const action of Object.keys(rule.actions) as Action[]) {
        const server = serverDecides(resource, action, [role], defaults)
        const ui = (ROLE_PERMISSIONS[role]?.[resource] ?? []).includes(action)
        if (server !== ui) out.push(`${role} ${resource}:${action}: server ${server ? 'allows' : 'refuses'}, UI ${ui ? 'allows' : 'refuses'}`)
      }
    }
  }
  return out
}

describe('ROLE_PERMISSIONS vs GET /roles/defaults', () => {
  it('covers every role the server defines', () => {
    expect([...serverDefaults.keys()].sort()).toEqual(Object.keys(ROLE_PERMISSIONS).sort())
  })

  it('agrees with the server on every pair the server decides', () => {
    expect(drift()).toEqual([])
  })

  it('names the frontend resources the server does not decide', () => {
    const resources = new Set(Object.values(ROLE_PERMISSIONS).flatMap((perms) => Object.keys(perms)))
    const undecided = [...resources].filter((resource) => !SERVER_RULES[resource as Resource]).sort()
    expect(undecided).toMatchInlineSnapshot(`
      [
        "analytics",
        "analytics:academic",
        "analytics:attendance",
        "analytics:financial",
        "announcements",
        "assessments",
        "classes",
        "classrooms",
        "communications",
        "dashboard",
        "departments",
        "edfi",
        "edfi:connections",
        "edfi:mapping",
        "edfi:sync",
        "employment-history",
        "expenses",
        "gradebook",
        "guardians",
        "hr",
        "hr:contracts",
        "hr:payroll",
        "hr:performance-reviews",
        "hr:professional-dev",
        "integrations",
        "integrations:google",
        "integrations:microsoft",
        "messages",
        "notifications",
        "parent-portal",
        "parent-portal:attendance",
        "parent-portal:fees",
        "parent-portal:grades",
        "parent-portal:schedule",
        "parents",
        "payroll",
        "reports:finance",
        "settings:school",
        "settings:tenant",
        "special-programs",
        "special-programs:504",
        "special-programs:ieps",
        "staff",
        "staff:assignments",
        "standards",
        "student-portal",
        "student-portal:assignments",
        "student-portal:attendance",
        "student-portal:grades",
        "student-portal:schedule",
        "teachers",
        "tuition",
      ]
    `)
  })
})

describe('serverDecides', () => {
  it('reads the server patterns: exact, comma list, wildcard and full wildcard', () => {
    expect(patternGrants('students:view', 'students:view')).toBe(true)
    expect(patternGrants('students:view,edit', 'students:edit')).toBe(true)
    expect(patternGrants('students:view,edit', 'students:delete')).toBe(false)
    expect(patternGrants('billing:*', 'billing:manage')).toBe(true)
    expect(patternGrants('*:*', 'grades:delete')).toBe(true)
    expect(patternGrants('staff-assignments:*', 'staff:view')).toBe(false)
  })

  it('leaves pairs the server does not enforce to the static matrix', () => {
    expect(serverDecides('settings', 'view', ['Teacher'], ['students:view'])).toBeUndefined()
    expect(serverDecides('students', 'manage', ['Principal'], ['students:*'])).toBeUndefined()
  })

  it('decides editing education organizations from the permission, not the role name', () => {
    const principal = serverDefaults.get('Principal') ?? []
    expect(serverDecides('education-organizations', 'edit', ['Principal'], principal)).toBe(false)
    expect(serverDecides('education-organizations', 'edit', ['VicePrincipal'], ['education-organizations:edit'])).toBe(true)
  })

  it('refuses billing to anyone without a finance staff role, whatever the permission says', () => {
    expect(serverDecides('billing', 'view', ['Parent'], ['billing:view'])).toBe(false)
    expect(serverDecides('billing', 'view', ['Teacher', 'Accountant'], ['billing:view'])).toBe(true)
  })
})

describe('exam pairs (wave 4)', () => {
  it('maps the frontend exam pairs onto the permissions the exam routes enforce', () => {
    expect(serverDecides('exams', 'manage', ['VicePrincipal'], ['exams:transition'])).toBe(true)
    expect(serverDecides('exams', 'manage', ['VicePrincipal'], ['exams:update'])).toBe(false)
    expect(serverDecides('exams', 'delete', ['Principal'], ['exams:update'])).toBe(false)
    expect(serverDecides('exam-scores', 'edit', ['Teacher'], ['exam-scores:enter'])).toBe(true)
    expect(serverDecides('exam-scores', 'edit', ['Teacher'], ['exams:update'])).toBe(false)
    expect(serverDecides('result-cards', 'approve', ['Principal'], ['result-cards:publish'])).toBe(true)
    expect(serverDecides('result-cards', 'edit', ['Principal'], ['result-cards:view'])).toBe(false)
  })

  it('follows the B1 default grants: Teachers enter scores and read enrolments but cannot change an exam', () => {
    const teacher = serverDefaults.get('Teacher') ?? []
    expect(serverDecides('exams', 'view', ['Teacher'], teacher)).toBe(true)
    expect(serverDecides('exam-scores', 'edit', ['Teacher'], teacher)).toBe(true)
    expect(serverDecides('exams', 'edit', ['Teacher'], teacher)).toBe(false)
    expect(serverDecides('enrollment', 'view', ['Teacher'], teacher)).toBe(true)
    expect(serverDecides('enrollment', 'edit', ['Teacher'], teacher)).toBe(false)
    expect(ROLE_PERMISSIONS.Teacher?.enrollment).toEqual(['view'])
    expect(serverDecides('exams', 'delete', ['VicePrincipal'], serverDefaults.get('VicePrincipal') ?? [])).toBe(false)
  })
})
