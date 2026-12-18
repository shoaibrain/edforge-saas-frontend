/**
 * Canonical E2E role/tenant data — single source of truth for agent-driven
 * role-based testing.
 *
 * Plain ESM (no TypeScript, no imports) so it is consumable by BOTH:
 *   - Playwright fixtures (e2e/fixtures/roles.ts, network.ts)
 *   - Node scripts (scripts/e2e/write-auth-states.mjs, mock-api-server.mjs)
 *
 * The seeded payloads mirror the Zustand persist contracts:
 *   - `edforge-auth`  localStorage → apps/shell/src/stores/auth.store.ts
 *     (PersistedAuth: { isAuthenticated, user: { id, tenantId, globalRole } };
 *     name and assignments come from the mocked /users/me)
 *   - `edforge-app`   cookie → app store ({ activeSchoolId, activeSchoolStatus,
 *     theme })
 *
 * IMPORTANT: the seeded state only satisfies the frontend's UI-state trust.
 * Real API calls carry no Cognito JWT and would 401 (which invalidates the
 * session via apps/shell/src/lib/api.ts) — always pair a seeded session with
 * the mocked API layer (e2e/fixtures/network.ts or scripts/e2e/mock-api-server.mjs).
 */

export const E2E_TENANT = {
  tenantId: 'tenant-e2e',
  tenantName: 'EdForge E2E School',
  tenantTier: 'pilot',
  subdomain: 'e2e',
  archetype: 'PABSON',
  country: 'NPL',
  schoolId: 'school-e2e',
  schoolName: 'EdForge E2E Secondary School',
  academicYearId: 'ay-2082-2083',
  academicYearName: '2082-2083',
}

/** The 9 school-scoped roles (packages/types/src/auth.ts SchoolRole). */
export const SCHOOL_ROLES = [
  'Principal',
  'VicePrincipal',
  'Teacher',
  'Accountant',
  'Staff',
  'Counselor',
  'Nurse',
  'Student',
  'Parent',
]

/** All seedable E2E roles: the TenantAdmin global role + 9 school roles. */
export const E2E_ROLES = ['TenantAdmin', ...SCHOOL_ROLES]

const kebab = (role) => role.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()

/** Kebab-case file/service identifier for a role (VicePrincipal → vice-principal). */
export function roleSlug(role) {
  return kebab(role)
}

function buildUser(role) {
  const slug = kebab(role)
  const isTenantAdmin = role === 'TenantAdmin'
  return {
    id: `e2e-${slug}`,
    email: `e2e-${slug}@e2e.edforge.local`,
    name: `E2E ${role}`,
    displayName: `E2E ${role}`,
    firstName: 'E2E',
    lastName: role,
    tenantId: E2E_TENANT.tenantId,
    globalRole: isTenantAdmin ? 'TenantAdmin' : 'StandardUser',
    // TenantAdmin mirrors the existing pabson-tenant.ts fixture: global admin
    // with a Principal assignment at the E2E school.
    assignments: { [E2E_TENANT.schoolId]: isTenantAdmin ? 'Principal' : role },
    ...(role === 'Parent' ? { childrenIds: ['stu-aarav'] } : {}),
  }
}

/**
 * The multi-role user (Round 4): Principal AND Teacher at the E2E school, with
 * the staff record that teaches three classrooms in the large school
 * (test-utils/fixtures/large-school.ts). Not in E2E_ROLES: the per-role specs
 * stay one role per user; specs that need several jobs name it directly.
 */
export const MULTI_ROLES = ['PrincipalTeacher']

function buildMultiRoleUser() {
  return {
    ...buildUser('Principal'),
    id: 'e2e-principal-teacher',
    email: 'e2e-principal-teacher@e2e.edforge.local',
    name: 'E2E PrincipalTeacher',
    displayName: 'E2E PrincipalTeacher',
    lastName: 'PrincipalTeacher',
    schoolRoles: { [E2E_TENANT.schoolId]: ['Principal', 'Teacher'] },
    staffId: 'staff-001',
  }
}

/** role → UserIdentity-shaped object (matches packages/types/src/auth.ts). */
export const ROLE_USERS = {
  ...Object.fromEntries(E2E_ROLES.map((r) => [r, buildUser(r)])),
  PrincipalTeacher: buildMultiRoleUser(),
}

export const AUTH_STORAGE_KEY = 'edforge-auth'

/** The `edforge-auth` localStorage value for a role. */
export function buildAuthStorageValue(role) {
  const user = ROLE_USERS[role]
  if (!user) throw new Error(`Unknown E2E role: ${role}`)
  return JSON.stringify({
    state: {
      user: { id: user.id, serviceUserId: user.id, tenantId: user.tenantId, globalRole: user.globalRole },
      isAuthenticated: true,
    },
    version: 0,
  })
}

/** Encoded `edforge-app` cookie value (active school + UI prefs). */
export function buildAppCookieValue({ theme = 'light' } = {}) {
  return encodeURIComponent(
    JSON.stringify({
      state: {
        activeSchoolId: E2E_TENANT.schoolId,
        activeSchoolStatus: 'active',
        theme,
      },
      version: 0,
    }),
  )
}

/**
 * Playwright `addCookies`-shaped cookie list (the app store's cookie), scoped
 * by target URL (works for localhost dev servers AND Vercel Previews). The
 * auth snapshot is localStorage: seed it with `authStorageInitScript`.
 */
export function cookiesForRole(role, baseURL, { theme = 'light' } = {}) {
  const expires = Math.floor(Date.now() / 1000) + 60 * 60
  return [{ name: 'edforge-app', value: buildAppCookieValue({ theme }), url: baseURL, sameSite: 'Lax', expires }]
}

/** `page.addInitScript` arguments that seed the role's auth snapshot before app scripts run. */
export function authStorageInitScript(role) {
  return [
    ([key, value]) => {
      localStorage.setItem(key, value)
    },
    [AUTH_STORAGE_KEY, buildAuthStorageValue(role)],
  ]
}

/**
 * Playwright storageState JSON for a role — consumed by the Playwright MCP
 * server's --storage-state flag (see .mcp.json / scripts/e2e/write-auth-states.mjs).
 * storageState requires domain+path (unlike addCookies' url shorthand).
 */
export function storageStateForRole(role, baseURL = 'http://localhost:3000', { theme = 'light' } = {}) {
  const { hostname, origin } = new URL(baseURL)
  const expires = Math.floor(Date.now() / 1000) + 24 * 60 * 60
  const common = { domain: hostname, path: '/', httpOnly: false, secure: false, sameSite: 'Lax', expires }
  return {
    cookies: [{ name: 'edforge-app', value: buildAppCookieValue({ theme }), ...common }],
    origins: [{ origin, localStorage: [{ name: AUTH_STORAGE_KEY, value: buildAuthStorageValue(role) }] }],
  }
}

/**
 * Browser-side snippet that swaps the session to another role WITHOUT
 * restarting the MCP server. Paste-run via the MCP `browser_evaluate` tool,
 * then reload. Works because the auth snapshot and app cookie are JS-written.
 *
 * Keeps the session-invalidated flag SET: it is the auth store's "don't
 * re-derive from Amplify" seam — without it, initializeAuth() nulls the
 * seeded user after mount (no real Cognito session exists in E2E).
 */
export function roleSwitchSnippet(role) {
  const auth = JSON.stringify(buildAuthStorageValue(role))
  const app = buildAppCookieValue({})
  return (
    `localStorage.setItem('${AUTH_STORAGE_KEY}', ${auth}); ` +
    `document.cookie = 'edforge-app=${app}; path=/; max-age=86400; SameSite=Lax'; ` +
    `sessionStorage.setItem('edforge-session-invalidated', 'true'); location.href = '/home';`
  )
}

/**
 * The second school of the two-school persona (#522, S12-06): a basic school
 * in another district of the same province, so the Schools hub has two rows,
 * a district count and a shared province to show.
 */
export const E2E_SECOND_SCHOOL = {
  schoolId: 'school-e2e-2',
  schoolName: 'EdForge E2E Basic School',
  schoolCode: 'E2E-02',
  schoolType: 'basic',
  academicYearId: 'ay-2082-2083-b',
  academicYearName: E2E_TENANT.academicYearName,
}

/** The two-school persona's addresses, by school id (district and province only). */
export const E2E_SCHOOL_ADDRESSES = {
  [E2E_TENANT.schoolId]: { district: 'Kathmandu', province: 'Bagmati' },
  [E2E_SECOND_SCHOOL.schoolId]: { district: 'Lalitpur', province: 'Bagmati' },
}

/** The organization admin of the two-school persona: TenantAdmin, assigned to both schools. */
export const TWO_SCHOOL_ADMIN = {
  ...ROLE_USERS.TenantAdmin,
  assignments: {
    [E2E_TENANT.schoolId]: 'Principal',
    [E2E_SECOND_SCHOOL.schoolId]: 'Principal',
  },
}
