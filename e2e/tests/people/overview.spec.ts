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

// Open every day, so the run's weekday never makes it a closed day.
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]

test.describe('People overview', () => {
  test('loads the remote and draws the staff room @smoke', async ({ page }) => {
    await mockPeopleApi(page, { schoolDays: EVERY_DAY })
    const errors = await collectConsoleErrors(page)
    await page.goto('/people')

    // Remote mounted inside the authenticated shell (not the "Loading…"
    // Suspense fallback, not RemoteModuleError).
    const nav = page.getByRole('complementary', { name: 'Navigation', exact: true })
    await expect(nav).toBeVisible()
    await expect(page.getByText(/could not be loaded|module error|try again/i)).toHaveCount(0)
    // On /people the shell sidebar switches to the People sub-nav — its
    // presence confirms the remote mounted and the shell recognized the route.
    await expect(nav.getByRole('link', { name: 'Staff', exact: true })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Leave', exact: true })).toBeVisible()
    // The overview (P5): the sentence lead, the staff room as faces by
    // department, Away today and Waiting on you. Anita is on sick leave and
    // Manisha on maternity leave, so both leave empty seats.
    await expect(page.getByRole('heading', { level: 2, name: /are working today\. Two are away\./ })).toBeVisible()
    const room = page.getByRole('region', { name: 'Staff room today' })
    await expect(room.getByRole('list', { name: 'Science' })).toBeVisible()
    await expect(room.getByText('Anita Gurung, away')).toBeAttached()
    await expect(page.getByRole('region', { name: 'Away today' }).getByRole('link', { name: /Anita Gurung/ })).toContainText('Sick leave')
    const waiting = page.getByRole('region', { name: 'Waiting on you' })
    await expect(waiting.getByRole('button', { name: 'Review leave' })).toBeVisible()
    await expect(waiting.getByText(/can't sign in yet/)).toBeVisible()
    await expect(page.getByText(/covered/)).toHaveCount(0)
    // No desktop "Coming soon" or "Not set up yet" marker remains on People.
    await expect(page.getByText(/Coming soon|Not set up yet/)).toHaveCount(0)

    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })

  test('asks for staff attendance where the school keeps it and it is not taken yet', async ({ page }) => {
    await mockPeopleApi(page, { staffAttendance: true, schoolDays: EVERY_DAY })
    await page.goto('/people')
    const waiting = page.getByRole('region', { name: 'Waiting on you' })
    await expect(waiting.getByText("Staff attendance isn't taken yet")).toBeVisible()
    await expect(waiting.getByRole('link', { name: /Staff attendance isn't taken yet/ })).toHaveAttribute('href', '/people/attendance')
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
