// spec: specs/shell/settings.md
// seed: e2e/tests/seed.spec.ts

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'

const SETTINGS_ROUTES = [
  '/settings',
  '/settings/account',
  '/settings/preferences',
  '/settings/security',
  '/settings/workspace',
  '/settings/organization',
  '/settings/organization/access',
  '/settings/organization/roles',
  '/settings/security-policies',
  '/settings/school',
]

test.describe('Settings navigation', () => {
  test('/settings opens Your profile, with the sidebar as the Settings list @smoke', async ({ page }) => {
    await page.goto('/settings')
    await expect(page).toHaveURL(/\/settings\/account/)
    const nav = page.getByRole('complementary', { name: 'Navigation', exact: true })
    // The Settings pages sit under the Settings place; people, roles and activity are one People & access row under Settings › Organization (#1160).
    for (const item of ['Your profile', 'Preferences', 'Sign-in & security', 'Workspace', 'Organization', 'People & access', 'Activity log']) {
      await expect(nav.getByRole('link', { name: item, exact: true })).toBeVisible()
    }
    for (const gone of ['Overview', 'Calendar & terms', 'Users & access', 'Roles & permissions']) {
      await expect(nav.getByRole('link', { name: gone, exact: true })).toHaveCount(0)
    }
  })

  test('Each settings tab renders without console errors', async ({ page }) => {
    // 8 sequential navigations; each lazy route chunk compiles on first hit
    // when running against a cold dev server.
    test.setTimeout(120_000)
    const errors = await collectConsoleErrors(page)
    for (const route of SETTINGS_ROUTES) {
      // domcontentloaded: unreachable external resources (fonts/CDNs) in
      // sandboxed environments can stall the full load event indefinitely
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await expect(
        page.getByRole('complementary', { name: 'Navigation', exact: true }),
        `expected the authenticated shell on ${route}`,
      ).toBeVisible()
      expect(new URL(page.url()).pathname, `bounced off ${route}`).not.toBe('/login')
    }
    // The two-step preference is read from Cognito itself (Amplify fetchMFAPreference), which a mocked
    // session cannot answer; a signed-in user has the session. Every other error still fails the test.
    const cognitoOnly = (e: string) => e.includes('User needs to be authenticated to call this API')
    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource') && !cognitoOnly(e)))
  })
})

// Auth Debug is dev-only by design (import.meta.env.DEV): a dev server shows it to TenantAdmin, a production build to no one.
const DEV_SERVER = process.env.PLAYWRIGHT_START_SERVER === '1'

test.describe('Settings gating — TenantAdmin', () => {
  test('Auth Debug is visible for TenantAdmin on a dev server, and on no production build', async ({ page }) => {
    await page.goto('/settings')
    const nav = page.getByRole('complementary', { name: 'Navigation', exact: true })
    await expect(nav.getByRole('link', { name: 'Your profile' })).toBeVisible()
    if (DEV_SERVER) await expect(nav.getByRole('link', { name: 'Auth Debug' })).toBeVisible()
    else await expect(nav.getByRole('link', { name: 'Auth Debug' })).toHaveCount(0)
  })
})

test.describe('Settings gating — Teacher', () => {
  test.use({ role: 'Teacher' })

  test('Auth Debug is hidden for Teacher', async ({ page }) => {
    await page.goto('/settings')
    const nav = page.getByRole('complementary', { name: 'Navigation', exact: true })
    await expect(nav.getByRole('link', { name: 'Your profile' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Auth Debug' })).toHaveCount(0)
  })
})

test.describe('Moved out of Settings (#711 PR-5) — one-release redirects', () => {
  test('old Settings URLs land on their new homes, keeping the query @smoke', async ({ page }) => {
    for (const [from, to] of [
      // People & access lives under Settings › Organization (S2-14); Roles is its tab (#1160).
      ['/settings/access?account=expired', /\/settings\/organization\/access\?account=expired/],
      ['/settings/roles', /\/settings\/organization\/access\?tab=roles$/],
      ['/settings/school/grades', /\/academics\/setup\/classes$/],
      ['/settings/school/rooms', /\/academics\/setup\/rooms$/],
    ] as const) {
      await page.goto(from, { waitUntil: 'domcontentloaded' })
      await expect(page, `redirect from ${from}`).toHaveURL(to)
    }
  })
})
