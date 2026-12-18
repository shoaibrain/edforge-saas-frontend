/**
 * Settings personas for vitest. Made-up people at made-up schools; the
 * single-role personas live in e2e/fixtures/role-data.mjs. These add the
 * multi-role cases the Settings rules turn on.
 */
import type { SchoolRole, UserIdentity } from '@edforge/types'
import type { School } from '@edforge/types'

const TEST_TENANT_ID = 'tenant-test'

export const SCHOOLS = {
  scoggins: { id: 'school-sm', name: 'Scoggins Middle School', code: 'DPPSW' },
  goldenGate: { id: 'school-gg', name: 'Golden Gate School', code: 'PC6330' },
  himalayan: { id: 'school-hm', name: 'Himalayan Model School', code: 'HMS01' },
  westfield: { id: 'school-wh', name: 'Westfield High School', code: 'WHS26' },
} as const

type SchoolKey = keyof typeof SCHOOLS

function identity(
  id: string,
  name: string,
  globalRole: UserIdentity['globalRole'],
  roles: Partial<Record<SchoolKey, SchoolRole[]>>,
): UserIdentity {
  const entries = Object.entries(roles) as [SchoolKey, SchoolRole[]][]
  return {
    id,
    name,
    displayName: name.split(' ')[0],
    email: `${name.toLowerCase().replace(/\s+/g, '.')}@example.edu`,
    tenantId: TEST_TENANT_ID,
    globalRole,
    assignments: Object.fromEntries(entries.map(([key, list]) => [SCHOOLS[key].id, list[0]])),
    schoolRoles: Object.fromEntries(entries.map(([key, list]) => [SCHOOLS[key].id, list])),
  }
}

export const PERSONAS = {
  /** A PABSON organization admin, who is also Principal at Scoggins. */
  orgAdmin: identity('user-asha', 'Asha Karki', 'TenantAdmin', { scoggins: ['Principal'] }),
  /** A GENERIC organization admin with no school role. */
  genericOrgAdmin: identity('user-dana', 'Dana Whitfield', 'TenantAdmin', {}),
  principal: identity('user-ramesh', 'Ramesh Thapa', 'StandardUser', { scoggins: ['Principal'] }),
  /** Principal of two schools. */
  principalOfTwo: identity('user-meera', 'Meera Joshi', 'StandardUser', { scoggins: ['Principal'], himalayan: ['Principal'] }),
  /** Teaches at Scoggins; parent of a child at Golden Gate. */
  teacherAndParent: identity('user-sita', 'Sita Gurung', 'StandardUser', { scoggins: ['Teacher'], goldenGate: ['Parent'] }),
  teacher: identity('user-bikash', 'Bikash Rai', 'StandardUser', { scoggins: ['Teacher'] }),
  parent: identity('user-kamala', 'Kamala Shrestha', 'StandardUser', { goldenGate: ['Parent'] }),
  /** A student at Scoggins, signed in to their own account. */
  student: identity('user-maya', 'Maya Lama', 'StandardUser', { scoggins: ['Student'] }),
} as const

export type PersonaKey = keyof typeof PERSONAS

/** A school row as `tenantService.getSchools` returns it. */
export function schoolRow(key: SchoolKey, overrides: Partial<School> = {}): School {
  const s = SCHOOLS[key]
  return {
    id: s.id,
    tenantId: TEST_TENANT_ID,
    name: s.name,
    code: s.code,
    status: 'active',
    isActive: true,
    ...overrides,
  } as School
}
