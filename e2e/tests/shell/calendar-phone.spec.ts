// A family's Calendar on a phone is its Schedule (pages/v2/calendar).
// seed: e2e/tests/seed.spec.ts

import { test, expect } from '../../fixtures/test'
import { expectNoHorizontalOverflow } from '../../fixtures/hig'

test.describe('Calendar — parent', () => {
  test.use({ role: 'Parent' })

  test('says it did not load when the year comes back without its days @phone', async ({ page }) => {
    await page.route('**/api/academics/attendance/school-calendar**', (route) => route.fulfill({ json: {} }))
    await page.goto('/calendar')
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
    await expect(page.getByText("This page couldn't open")).toHaveCount(0)
  })

  test('opens what is coming, with no other view @phone', async ({ page }) => {
    // The shared mock answers an unnamed read with {}, which no server sends and the page cannot draw.
    await page.route('**/api/academics/attendance/school-calendar**', (route) =>
      route.fulfill({ json: { schoolWeek: [0, 1, 2, 3, 4, 5], startDate: '2026-04-14', endDate: '2027-04-13', days: [], months: [], blocks: [], terms: [], exams: [], fees: [] } }),
    )
    await page.route('**/api/finance/schools/*/invoices**', (route) => route.fulfill({ json: { items: [] } }))
    await page.goto('/calendar?view=month')
    await expect(page.locator('[data-unit="shell-calendar-schedule"]')).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Month' })).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  })
})
