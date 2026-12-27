// Regression guard for the login flash-of-wrong-content bug: a student whose
// assignments have not resolved yet must never see the admin quick actions
// ("Add Student") — the bootstrap gate holds a loading screen until
// /users/me assignments and the active school are resolved.

import { test, expect } from '../../fixtures/test'

test.describe('Bootstrap gate — login flash regression', () => {
  test.use({ role: 'Student' })

  test('student never sees admin quick actions while context resolves @smoke', async ({ page }) => {
    // Make the seeded session look like a real fresh login: the persisted
    // auth snapshot never carries assignments (initializeAuth's placeholder),
    // and dropping the app cookie leaves no persisted school context — the
    // exact window of the flash bug.
    await page.context().clearCookies()

    // Widen the resolution window: delay /users/me (registered after the
    // fixture mock, so it runs first; fallback() then hits the mock).
    await page.route('**/api/users/me', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800))
      await route.fallback()
    })

    await page.goto('/home')

    // While context resolves, the branded loader is up and no role-specific
    // content — least of all admin actions — has painted.
    await expect(page.getByText('Add Student')).toHaveCount(0)

    // The student's Today eventually renders, with the portal's places…
    const nav = page.getByRole('complementary', { name: 'Navigation', exact: true })
    await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible({ timeout: 15_000 })
    await expect(nav.getByRole('link', { name: 'Today', exact: true })).toBeVisible()

    // …and the admin actions still never appeared. The last two are what an
    // administrator's Today offers now; the student's must not.
    await expect(page.getByText('Add Student')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Open Finance' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Set up classes' })).toHaveCount(0)
  })
})
