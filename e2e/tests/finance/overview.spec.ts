// Finance Overview (Wave 3, H1–H3). Pins:
//   - it opens on the whole academic year with the three questions: money
//     in, billed (with the share of those bills paid), owed now
//   - Today narrows the period and is kept in the URL
//   - Needs you and the side cards render from the server's summaries (S4-06)
//     (no dashboard-summary tiles)

import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, pinSchoolDay } from '../../fixtures/finance'

test.describe('Finance overview', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(async ({ page }) => {
    // Dev-mode MF remotes compile on first hit — allow for the cold start.
    test.setTimeout(60_000)
    // "So far" and Today are read against the school's today, inside the year.
    await pinSchoolDay(page)
  })

  test('opens on the whole year with money in, billed and owed now', async ({ page }) => {
    await mockFinanceApi(page)
    await page.goto('/finance')
    const band = page.getByRole('region', { name: 'Money in, billing, and what is owed' })
    await expect(band.getByText(/^Money in · all of .* so far$/)).toBeVisible()
    await expect(band.getByText(/^Billed · all of .* so far$/)).toBeVisible()
    await expect(band.getByText('Owed now')).toBeVisible()
    await expect(band.getByRole('radio', { name: /All year|The whole year/ })).toHaveAttribute('aria-checked', 'true')
  })

  test('Today narrows the period and stays in the URL', async ({ page }) => {
    await mockFinanceApi(page)
    await page.goto('/finance')
    await page.getByRole('button', { name: /^Today/ }).click()
    await expect(page).toHaveURL(/period=today/)
    await expect(page.getByText(/^Money in · today,/)).toBeVisible()
  })

  test('shows the working cards and no dashboard tiles', async ({ page }) => {
    await mockFinanceApi(page)
    await page.goto('/finance')
    await expect(page.getByRole('region', { name: 'Needs you' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Today at the counter' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Agreements' })).toBeVisible()
    await expect(page.getByTestId('finance-overview-kpis')).toHaveCount(0)
    await expect(page.getByText(/Something went wrong|This page didn't open/)).toHaveCount(0)
  })
})
