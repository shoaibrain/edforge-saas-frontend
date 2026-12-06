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
  '/settings/branding',
]

test.describe('Settings navigation', () => {
  test('/settings opens Your profile, with the sidebar as the Settings list @smoke', async ({ page }) => {
    await page.goto('/settings')
    await expect(page).toHaveURL(/\/settings\/account/)
    const nav = page.getByRole('navigation', { name: 'Sidebar navigation' })
    // Users & access and Roles & permissions are Settings › Organization rows again (S2-14, R4-2).
    for (const item of ['Your profile', 'Preferences', 'Sign-in & security', 'Workspace', 'Organization', 'Users & access', 'Roles & permissions', 'Activity log']) {
      await expect(nav.getByRole('link', { name: item, exact: true })).toBeVisible()
    }
    for (const gone of ['Overview', 'Calendar & terms']) {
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
        page.getByRole('navigation', { name: 'Sidebar navigation' }),
        `expected the authenticated shell on ${route}`,
      ).toBeVisible()
      expect(new URL(page.url()).pathname, `bounced off ${route}`).not.toBe('/login')
    }
    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })
})

test.describe('Settings gating — TenantAdmin', () => {
  test('Auth Debug is visible for TenantAdmin', async ({ page }) => {
    await page.goto('/settings')
    const nav = page.getByRole('navigation', { name: 'Sidebar navigation' })
    await expect(nav.getByRole('link', { name: 'Auth Debug' })).toBeVisible()
  })
})

test.describe('Settings gating — Teacher', () => {
  test.use({ role: 'Teacher' })

  test('Auth Debug is hidden for Teacher', async ({ page }) => {
    await page.goto('/settings')
    const nav = page.getByRole('navigation', { name: 'Sidebar navigation' })
    await expect(nav.getByRole('link', { name: 'Your profile' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Auth Debug' })).toHaveCount(0)
  })
})

test.describe('Moved out of Settings (#711 PR-5) — one-release redirects', () => {
  test('old Settings URLs land on their new homes, keeping the query @smoke', async ({ page }) => {
    for (const [from, to] of [
      // Access and roles are Settings › Organization rows again (S2-14).
      ['/settings/access?account=expired', /\/settings\/organization\/access\?account=expired/],
      ['/settings/roles', /\/settings\/organization\/roles$/],
      ['/people/access?account=expired', /\/settings\/organization\/access\?account=expired/],
      ['/people/roles', /\/settings\/organization\/roles$/],
      ['/settings/school/grades', /\/academics\/setup\/grades$/],
      ['/settings/school/rooms', /\/academics\/setup\/rooms$/],
    ] as const) {
      await page.goto(from, { waitUntil: 'domcontentloaded' })
      await expect(page, `redirect from ${from}`).toHaveURL(to)
    }
  })
})
