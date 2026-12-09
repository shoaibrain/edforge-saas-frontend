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
  /** Principal + Teacher at the E2E school (MULTI_ROLES; not in E2E_ROLES). */
  | 'PrincipalTeacher'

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
  /** Every role per school, when the user holds more than one. */
  schoolRoles?: Record<string, string[]>
  /** The linked staff record (GET /users/:id staffId). */
  staffId?: string
  childrenIds?: string[]
}

export declare const E2E_TENANT: E2ETenant
export declare const SCHOOL_ROLES: readonly E2ERole[]
export declare const E2E_ROLES: readonly E2ERole[]
export declare const MULTI_ROLES: readonly E2ERole[]
export declare const ROLE_USERS: Record<E2ERole, E2EUser>
export declare function roleSlug(role: E2ERole): string
export declare const AUTH_STORAGE_KEY: 'edforge-auth'
export declare function buildAuthStorageValue(role: E2ERole): string
export declare function buildAppCookieValue(opts?: { theme?: string }): string
export declare function cookiesForRole(
  role: E2ERole,
  baseURL: string,
  opts?: { theme?: string },
): Parameters<ReturnType<Page['context']>['addCookies']>[0]
export declare function authStorageInitScript(
  role: E2ERole,
): [([key, value]: [string, string]) => void, [string, string]]
export declare function storageStateForRole(
  role: E2ERole,
  baseURL?: string,
  opts?: { theme?: string },
): { cookies: Cookie[]; origins: { origin: string; localStorage: { name: string; value: string }[] }[] }
export declare function roleSwitchSnippet(role: E2ERole): string

export interface E2ESecondSchool {
  schoolId: string
  schoolName: string
  schoolCode: string
  schoolType: string
  academicYearId: string
  academicYearName: string
}

/** The second school of the two-school persona (#522, S12-06). */
export declare const E2E_SECOND_SCHOOL: E2ESecondSchool
/** District and province of each two-school persona school, by school id. */
export declare const E2E_SCHOOL_ADDRESSES: Record<string, { district: string; province: string }>
/** The two-school persona's TenantAdmin, assigned to both schools. */
export declare const TWO_SCHOOL_ADMIN: E2EUser
