// spec: specs/people/overview.md
// seed: e2e/tests/seed.spec.ts
//
// People is a federated remote (loaded by the shell at /people/$*). Run against
// served remotes: PLAYWRIGHT_START_SERVER=1 (dev:mvp) locally, or the
// consolidated build-deploy output in CI — a shell-only preview cannot load the
// remote. See docs/testing/rollout-playbook.md.

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'
import { mockPeopleApi } from '../../fixtures/people'
import { freezeSchoolDay } from '../../fixtures/core-routes'

test.describe('People overview', () => {
  test('loads the remote and draws the staff room @smoke', async ({ page }) => {
    await mockPeopleApi(page)
    const errors = await collectConsoleErrors(page)
    await page.goto('/people')

    // Remote mounted inside the authenticated shell (not the "Loading…"
    // Suspense fallback, not RemoteModuleError).
    const nav = page.getByRole('complementary', { name: 'Navigation', exact: true })
    await expect(nav).toBeVisible()
    await expect(page.getByText(/could not be loaded|module error|try again/i)).toHaveCount(0)
    // The sidebar names People, which opens its Staff page (design 2.0.2), so the shell recognized
    // the route context around the mounted remote.
    await expect(nav.getByRole('link', { name: 'People', exact: true })).toHaveAttribute('href', '/people/staff')
    // The staff room band (S10-03) leads with what needs doing; the faces sit
    // in Who's in today below it. Anita is on sick leave, so she is marked away.
    const band = page.getByRole('region', { name: 'The staff room today' })
    await expect(band.getByText('Working today')).toBeVisible()
    await expect(page.getByRole('region', { name: "Who's in today" }).getByRole('link', { name: 'Anita Gurung, away' })).toBeVisible()
    await expect(band.getByText('Leave to decide')).toBeVisible()
    await expect(band.getByText("Can't sign in", { exact: true }).last()).toBeVisible()
    await expect(page.getByRole('region', { name: 'Leave this week' })).toContainText('Anita Gurung')
    await expect(page.getByRole('region', { name: 'Teams' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Users, access and roles are set up in Settings/ })).toHaveAttribute('href', '/settings/organization/access')
    // No desktop "Coming soon" or "Not set up yet" marker remains on People.
    await expect(page.getByText(/Coming soon|Not set up yet/)).toHaveCount(0)

    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })

  test('In today opens the staff attendance day list where the school keeps it', async ({ page }) => {
    await mockPeopleApi(page, { staffAttendance: true })
    // On the school's day off the band says Closed today instead.
    await freezeSchoolDay(page)
    await page.goto('/people')
    const band = page.getByRole('region', { name: 'The staff room today' })
    await expect(band.getByText('In today')).toBeVisible()
    await expect(band.getByRole('link', { name: /Take attendance/ })).toHaveAttribute('href', '/people/attendance')
  })
})

test.describe('People overview — empty roster', () => {
  test.beforeEach(async ({ page }) => {
    await mockPeopleApi(page, { empty: true })
  })

  test('renders cleanly with no staff', async ({ page }) => {
    await page.goto('/people')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    await expect(page.getByText(/could not be loaded|module error/i)).toHaveCount(0)
    await expect(page.getByText('Anita Gurung')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Add the people who work here' })).toBeVisible()
  })
})
