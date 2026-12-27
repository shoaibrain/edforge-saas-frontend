// The new Finance overview (design 2.0, modules/finance/overview/home), behind its page switch (asSampleTenant). Pins:
//   - what is still to come in, by how late it is (owedSummary of the year's summary)
//   - the year's collection against what was billed
//   - the money jobs, and no charts or link rows: the places are in the nav
//   - a malformed owed summary leaves owed out, never a 0, and never crashes

import { test, expect } from '../../fixtures/test'
import { asSampleTenant } from '../../fixtures/sample-flags'
import { dashboardSummary, mockFinanceApi, pinSchoolDay } from '../../fixtures/finance'

test.describe('The new Finance overview', () => {
  test.use({ role: 'TenantAdmin' })

  test.beforeEach(async ({ page }) => {
    // Dev-mode MF remotes compile on first hit — allow for the cold start.
    test.setTimeout(60_000)
    // Today is read against the school's today, inside the year.
    await pinSchoolDay(page)
  })

  test('shows the year’s collection, what is still to come and the money jobs', async ({ page }) => {
    await mockFinanceApi(page)
    await asSampleTenant(page)
    await page.goto('/finance')
    await expect(page.getByRole('heading', { level: 1, name: 'Finance' })).toBeVisible()
    // Owed NPR 1.8 lakh = not due 90,000 + late 45,000 + 45,000.
    await expect(page.getByTestId('figure-owed')).toHaveAttribute('data-value', '180000')
    await expect(page.getByTestId('figure-paidSoFar')).toHaveAttribute('data-value', '64')
    const jobs = page.getByRole('group', { name: 'Usual jobs' })
    await expect(jobs.getByRole('link', { name: 'Take payment' })).toBeVisible()
    await expect(jobs.getByRole('link', { name: 'Bill students' })).toBeVisible()
    await expect(page.getByRole('figure')).toHaveCount(0)
    await expect(page.getByText(/Something went wrong|This page didn't open/)).toHaveCount(0)
  })

  test('a malformed owed summary leaves owed out and the page still opens', async ({ page }) => {
    await mockFinanceApi(page, { dashboard: dashboardSummary({ agingReport: { Current: 90000 }, outstanding: '180000' }) })
    await asSampleTenant(page)
    await page.goto('/finance')
    await expect(page.getByRole('group', { name: 'Usual jobs' }).getByRole('link', { name: 'Take payment' })).toBeVisible()
    await expect(page.getByTestId('figure-owed')).toHaveCount(0)
    await expect(page.getByText(/still to come in/)).toHaveCount(0)
    await expect(page.getByText(/Something went wrong|This page didn't open/)).toHaveCount(0)
  })
})
