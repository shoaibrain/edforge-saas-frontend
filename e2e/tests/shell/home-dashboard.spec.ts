// spec: specs/shell/home-dashboard.md
// seed: e2e/tests/seed.spec.ts

import { test, expect } from '../../fixtures/test'
import { collectConsoleErrors, expectNoConsoleErrors } from '../../fixtures/roles'

test.describe('Today on a desktop', () => {
  test('opens on the Today band with the attendance column @smoke', async ({ page }) => {
    await page.goto('/home')
    const band = page.getByRole('region', { name: 'Today', exact: true })
    // The page head carries the one title and the day (Round 4 C-01); the band carries the figures.
    await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
    await expect(band.getByText('Attendance', { exact: true })).toBeVisible()
  })

  test('Today renders without console errors', async ({ page }) => {
    const errors = await collectConsoleErrors(page)
    await page.goto('/home')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Today', exact: true }).getByText('Attendance', { exact: true })).toBeVisible()
    // External resources (fonts/CDNs) are unreachable in sandboxed E2E
    // environments — only application errors are the gate here.
    await expectNoConsoleErrors(errors.filter((e) => !e.includes('Failed to load resource')))
  })
})

test.describe('Role-flavored home — Student', () => {
  test.use({ role: 'Student' })

  test('Student lands on the student portal home', async ({ page }) => {
    await page.goto('/home')
    // The approved student sidebar holds Today, Calendar and Settings; no school places.
    const links = page.getByRole('complementary', { name: 'Navigation', exact: true }).getByRole('link')
    await expect(links).toHaveText(['Today', 'Calendar', 'Settings'])
  })
})

test.describe('Role-flavored home — Parent', () => {
  test.use({ role: 'Parent' })

  test('a parent’s Today is at /home, with their children on it', async ({ page }) => {
    await page.goto('/home')
    await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
    await expect(page).toHaveURL(/\/home$/)
    const links = page.getByRole('complementary', { name: 'Navigation', exact: true }).getByRole('link')
    await expect(links).toHaveText(['Today', 'Fees', 'Settings'])
  })
})
