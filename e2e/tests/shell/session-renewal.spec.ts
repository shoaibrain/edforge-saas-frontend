/**
 * One 401 is not the end of a session: the app renews quietly and asks again.
 * A renewal that cannot reach sign-in keeps the person signed in; only sign-in
 * saying the session is over, or a revoked session, goes to the sign-in page.
 */
import { expect, test, type Page, type Route } from '@playwright/test'
import { cookiesForRole, AUTH_STORAGE_KEY, E2E_TENANT, ROLE_USERS } from '../../fixtures/role-data.mjs'
import { mockShellApi } from '../../fixtures/network'

const CLIENT = 'e2eclient000'
const user = ROLE_USERS.TenantAdmin
const COGNITO = 'https://cognito-idp.us-west-2.amazonaws.com/**'

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
const jwt = (claims: object) => `${part({ alg: 'RS256', kid: 'e2e' })}.${part(claims)}.e2e`

function tokens(name: string, expiresIn: number) {
  const now = Math.floor(Date.now() / 1000)
  const base = { sub: user.id, iat: now + expiresIn - 3600, exp: now + expiresIn, auth_time: now - 7200, origin_jti: 'e2e-origin', jti: name }
  return {
    id: jwt({ ...base, token_use: 'id', aud: CLIENT, email: user.email, name: user.name, 'cognito:username': user.id, 'custom:tenantId': E2E_TENANT.tenantId, 'custom:userRole': 'TenantAdmin', 'custom:tenantName': 'E2E', 'custom:tenantTier': 'basic' }),
    access: jwt({ ...base, token_use: 'access', username: user.id }),
  }
}

interface Rig {
  signIn: 'up' | 'down' | 'over'
  renewals: number
  /** Id tokens the API refuses. */
  refused: Set<string>
  revoked: boolean
}

async function open(page: Page, held: ReturnType<typeof tokens>, rig: Rig) {
  await page.context().addCookies(cookiesForRole('TenantAdmin', process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000'))
  await page.addInitScript(
    ([authKey, auth, prefix, username, id, access]) => {
      // Once per tab: a sign-out must not be undone by the next page load.
      if (sessionStorage.getItem('e2e-seeded')) return
      sessionStorage.setItem('e2e-seeded', '1')
      localStorage.setItem(authKey, auth)
      localStorage.setItem(`${prefix}.LastAuthUser`, username)
      localStorage.setItem(`${prefix}.${username}.idToken`, id)
      localStorage.setItem(`${prefix}.${username}.accessToken`, access)
      localStorage.setItem(`${prefix}.${username}.refreshToken`, 'e2e-refresh')
      localStorage.setItem(`${prefix}.${username}.clockDrift`, '0')
    },
    [AUTH_STORAGE_KEY, JSON.stringify({ state: { isAuthenticated: true, user: { id: user.id, tenantId: user.tenantId, globalRole: user.globalRole } }, version: 0 }), `CognitoIdentityServiceProvider.${CLIENT}`, user.id, held.id, held.access] as const,
  )

  await mockShellApi(page, 'TenantAdmin')
  // Registered last, so it is asked first: the gateway's refusal, else the usual mocks.
  await page.route('**/api/**', async (route: Route) => {
    const bearer = route.request().headers()['authorization']?.replace('Bearer ', '')
    const payload = bearer ? (JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString()) as { exp: number }) : null
    if (rig.revoked) return route.fulfill({ status: 401, json: { message: 'Session has been revoked' } })
    if (!bearer || !payload || payload.exp * 1000 < Date.now() || rig.refused.has(bearer)) return route.fulfill({ status: 401, json: { message: 'Unauthorized' } })
    return route.fallback()
  })

  await page.route(COGNITO, async (route) => {
    const target = route.request().headers()['x-amz-target'] ?? ''
    const headers = { 'access-control-allow-origin': '*' }
    if (!target.includes('GetTokensFromRefreshToken')) return route.fulfill({ status: 200, headers, json: {} })
    rig.renewals++
    if (rig.signIn === 'down') return route.abort('internetdisconnected')
    if (rig.signIn === 'over') return route.fulfill({ status: 400, headers: { ...headers, 'x-amzn-errortype': 'NotAuthorizedException' }, json: { __type: 'NotAuthorizedException', message: 'Refresh Token has expired' } })
    const fresh = tokens(`fresh-${rig.renewals}`, 3600)
    return route.fulfill({ status: 200, headers, json: { AuthenticationResult: { IdToken: fresh.id, AccessToken: fresh.access, ExpiresIn: 3600, TokenType: 'Bearer' } } })
  })
}

const signedInUser = (page: Page) => page.evaluate((key) => localStorage.getItem(`CognitoIdentityServiceProvider.${key}.LastAuthUser`), CLIENT)

test('a renewal that cannot reach sign-in does not sign anyone out', async ({ page }) => {
  const rig: Rig = { signIn: 'down', renewals: 0, refused: new Set(), revoked: false }
  await open(page, tokens('lapsed', -60), rig)
  const refused = page.waitForResponse((r) => r.url().includes('/api/') && r.status() === 401)
  await page.goto('/home')
  await refused
  await page.waitForTimeout(2000)
  expect(new URL(page.url()).pathname).toBe('/home')
  expect(await signedInUser(page)).toBe(user.id)

  rig.signIn = 'up'
  const answered = page.waitForResponse((r) => r.url().includes('/api/users/me') && r.status() === 200)
  await page.reload()
  await answered
  expect(new URL(page.url()).pathname).toBe('/home')
})

test('a token the server refuses is renewed and the request sent again', async ({ page }) => {
  const held = tokens('held', 3600)
  const rig: Rig = { signIn: 'up', renewals: 0, refused: new Set([held.id]), revoked: false }
  await open(page, held, rig)
  const answered = page.waitForResponse((r) => r.url().includes('/api/users/me') && r.status() === 200)
  await page.goto('/home')
  await answered
  await page.waitForTimeout(1500)
  expect(new URL(page.url()).pathname).toBe('/home')
  expect(rig.renewals).toBeGreaterThan(0)
})

test('a session that is over still goes to sign-in', async ({ page }) => {
  const rig: Rig = { signIn: 'over', renewals: 0, refused: new Set(), revoked: false }
  await open(page, tokens('lapsed', -60), rig)
  await page.goto('/home')
  await expect(page).toHaveURL(/\/login/)
})

test('signing out in another tab signs this one out', async ({ page }) => {
  const rig: Rig = { signIn: 'up', renewals: 0, refused: new Set(), revoked: false }
  await open(page, tokens('held', 3600), rig)
  const answered = page.waitForResponse((r) => r.url().includes('/api/users/me') && r.status() === 200)
  await page.goto('/home')
  await answered
  // What a sign-out elsewhere leaves behind in this browser: no tokens.
  await page.evaluate((client) => {
    for (const key of Object.keys(localStorage)) if (key.startsWith(`CognitoIdentityServiceProvider.${client}`)) localStorage.removeItem(key)
  }, CLIENT)
  // Move on inside the app, without a reload; a read still in flight may have got there first.
  await page.evaluate(() => {
    history.pushState({}, '', '/people')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page).toHaveURL(/\/login/)
  expect(rig.renewals).toBe(0)
})

test('a revoked session goes to sign-in, saying why, without renewing', async ({ page }) => {
  const rig: Rig = { signIn: 'up', renewals: 0, refused: new Set(), revoked: true }
  await open(page, tokens('held', 3600), rig)
  await page.goto('/home')
  await expect(page).toHaveURL(/\/login\?reason=revoked/)
  expect(rig.renewals).toBe(0)
})
