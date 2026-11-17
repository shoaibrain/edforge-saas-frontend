/** Hand-written types for role-data.mjs (plain ESM shared with node scripts). */
import type { Cookie, Page } from '@playwright/test'

export type E2ERole =
  | 'TenantAdmin'
  | 'Principal'
  | 'VicePrincipal'
  | 'Teacher'
  | 'Accountant'
  | 'Staff'
  | 'Counselor'
  | 'Nurse'
  | 'Student'
  | 'Parent'

/** Multi-role and edge personas, seeded the same way as the single roles. */
export type E2EPersona = 'TeacherParent' | 'NoSchoolRole' | 'TeacherTwoSchools'

/** Any seedable identity: a single role or a persona. */
export type E2EIdentity = E2ERole | E2EPersona

export interface E2ETenant {
  tenantId: string
  tenantName: string
  tenantTier: string
  subdomain: string
  archetype: string
  country: string
  schoolId: string
  schoolName: string
  academicYearId: string
  academicYearName: string
}

export interface E2EUser {
  id: string
  email: string
  name: string
  displayName: string
  firstName: string
  lastName: string
  tenantId: string
  globalRole: 'TenantAdmin' | 'StandardUser'
  assignments: Record<string, string>
  schoolRoles?: Record<string, string[]>
  childrenIds?: string[]
}

export interface E2EMeAssignment {
  schoolId: string
  schoolName: string
  role: string
  roles?: string[]
}

export declare const E2E_TENANT: E2ETenant
export declare const E2E_SECOND_SCHOOL: { schoolId: string; schoolName: string }
export declare const SCHOOL_ROLES: readonly E2ERole[]
export declare const E2E_ROLES: readonly E2ERole[]
export declare const E2E_PERSONAS: readonly E2EPersona[]
export declare const ALL_E2E_IDENTITIES: readonly E2EIdentity[]
export declare const ROLE_USERS: Record<E2EIdentity, E2EUser>
export declare function roleSlug(role: E2EIdentity): string
export declare function meAssignments(role: E2EIdentity): E2EMeAssignment[]
export declare function activeSchoolIdFor(role: E2EIdentity): string | null
export declare function schoolsFor(role: E2EIdentity): Array<Record<string, unknown> & { schoolId: string; name: string }>
export declare function buildAuthCookieValue(role: E2EIdentity): string
export declare function buildAppCookieValue(opts?: { theme?: string; role?: E2EIdentity }): string
export declare function cookiesForRole(
  role: E2EIdentity,
  baseURL: string,
  opts?: { theme?: string },
): Parameters<ReturnType<Page['context']>['addCookies']>[0]
export declare function storageStateForRole(
  role: E2EIdentity,
  baseURL?: string,
  opts?: { theme?: string },
): { cookies: Cookie[]; origins: never[] }
export declare function roleSwitchSnippet(role: E2EIdentity): string
