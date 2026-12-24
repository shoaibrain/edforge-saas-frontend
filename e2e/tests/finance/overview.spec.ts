// Finance overview (S10-02, Round 4 C-08). Pins:
//   - the band's strip is the year's collection against what was billed
//   - its columns lead with the number and carry one action each
//   - the charts Owed by age (the owed model, owedSummary of the year's
//     summary) and Paid by method sit beside Today, then the link rows
//   - a malformed owed summary leaves owed out, never a 0, and never crashes

import { test, expect } from '../../fixtures/test'
import { dashboardSummary, mockFinanceApi, pinSchoolDay } from '../../fixtures/finance'

test.describe('Finance overview', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(async ({ page }) => {
    // Dev-mode MF remotes compile on first hit — allow for the cold start.
    test.setTimeout(60_000)
    // Today is read against the school's today, inside the year.
    await pinSchoolDay(page)
  })

  test('opens on the band: billed this year, collected of billed, and the columns', async ({ page }) => {
    await mockFinanceApi(page)
    await page.goto('/finance')
    const band = page.getByRole('region', { name: "This year's billing and what is owed" })
    await expect(band.getByText('Billed this year')).toBeVisible()
    await expect(band.getByText("owed = this year's open invoices = not due + late")).toBeVisible()
    await expect(band.getByText(/^Collected (NPR|on this year's bills)/)).toBeVisible()
    await expect(band.getByText(/billed this year$/)).toBeVisible()
    await expect(band.getByText('Late', { exact: true })).toBeVisible()
    await expect(band.getByText('Not sent')).toBeVisible()
    await expect(band.getByRole('link', { name: /See them/ }).first()).toBeVisible()
  })

  test('charts owed by age and paid by method beside Today, then the link rows, and no old cards', async ({ page }) => {
    await mockFinanceApi(page, { dashboard: dashboardSummary({ paymentsByGatewayAmount: { cash: 240000, bank_transfer: 80000 } }) })
    await page.goto('/finance')
    // Owed NPR 1.8 lakh = not due 90,000 + late 45,000 + 45,000.
    const owed = page.getByRole('figure', { name: /^Owed NPR 1\.8 lakh/ })
    await expect(owed).toBeVisible()
    await expect(page.getByTestId('figure-owed')).toHaveAttribute('data-value', '180000')
    await expect(owed.getByRole('table')).toContainText('Not due')
    const methods = page.getByRole('figure', { name: 'Paid by method' })
    await expect(methods.getByRole('table')).toContainText('Cash')
    await expect(methods.getByRole('table')).toContainText('75%')
    await expect(page.getByRole('region', { name: /^Today NPR/ })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Also in Finance' }).getByRole('link', { name: /Fees billed twice/ })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Set up' }).getByRole('link', { name: /Fee structures/ })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Today at the counter' })).toHaveCount(0)
    await expect(page.getByText(/Something went wrong|This page didn't open/)).toHaveCount(0)
  })

  test('a malformed owed summary leaves owed out and the page still opens', async ({ page }) => {
    await mockFinanceApi(page, { dashboard: dashboardSummary({ agingReport: { Current: 90000 }, outstanding: '180000' }) })
    await page.goto('/finance')
    const band = page.getByRole('region', { name: "This year's billing and what is owed" })
    await expect(band.getByText(/Owed isn’t shown/)).toBeVisible()
    await expect(page.getByRole('figure', { name: /^Owed/ })).toHaveCount(0)
    await expect(band.getByText('Late', { exact: true })).toHaveCount(0)
    await expect(page.getByText(/Something went wrong|This page didn't open/)).toHaveCount(0)
  })
})
