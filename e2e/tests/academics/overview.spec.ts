// spec: specs/academics/overview.md
// seed: e2e/tests/seed.spec.ts
//
// Academics is a federated remote (loaded by the shell at /academics/$*).
// Run against served remotes: PLAYWRIGHT_START_SERVER=1 (dev:mvp) locally, or
// the consolidated build-deploy output in CI — a shell-only preview cannot load
// the remote. See docs/testing/rollout-playbook.md.

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'
import { mockAcademicsApi } from '../../fixtures/academics'

test.describe('Academics overview', () => {
  test.beforeEach(async ({ page }) => {
    await mockAcademicsApi(page)
  })

  test('loads the remote without console errors @smoke', async ({ page }) => {
    const errors = await collectConsoleErrors(page)
    await page.goto('/academics')
    // Remote mounted inside the authenticated shell (not the "Loading…"
    // Suspense fallback, not RemoteModuleError).
    const nav = page.getByRole('complementary', { name: 'Navigation', exact: true })
    await expect(nav).toBeVisible()
    await expect(page.getByText(/could not be loaded|module error|try again/i)).toHaveCount(0)
    // The sidebar names Academics (the organization admin's Academics is one of its more places,
    // design 2.0.2), so the shell recognized the route context around the mounted remote.
    await expect(nav.getByRole('link', { name: 'Academics' })).toBeVisible()
    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })
})
