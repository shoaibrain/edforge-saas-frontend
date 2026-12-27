// Fee structures (Wave 3, H4–H7). Pins:
//   - the year's fees, grouped by type, with a quick look
//   - By fee | Price sheet keeps the view in the URL
//   - New fee and Change price are pages, not a modal

import { test, expect } from '../../fixtures/test'
import { mockFinanceApi } from '../../fixtures/finance'

test.describe('Fee structures', () => {
  test.use({ role: 'TenantAdmin' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('lists the fees grouped by type and opens a quick look', async ({ page }) => {
    await mockFinanceApi(page)
    await page.goto('/finance/configuration/fee-structures?view=list&chip=all')
    await expect(page.getByRole('region', { name: 'What a year at school costs' })).toBeVisible()
    await page.getByRole('row', { name: /Tuition Fee/ }).click()
    const quick = page.getByRole('complementary', { name: 'Fee quick look' })
    await expect(quick.getByText('Price history')).toBeVisible()
    await expect(page).toHaveURL(/sel=fee-tuition/)
  })

  test('the price sheet is a view in the URL', async ({ page }) => {
    await mockFinanceApi(page)
    await page.goto('/finance/configuration/fee-structures?view=list')
    await page.getByRole('tab', { name: 'Price sheet' }).click()
    await expect(page).toHaveURL(/view=sheet/)
    await expect(page.getByRole('table', { name: 'Price sheet: fees by grade' })).toBeVisible()
  })

  test('New fee opens its own page', async ({ page }) => {
    await mockFinanceApi(page)
    await page.goto('/finance/configuration/fee-structures?view=list')
    await page.getByRole('button', { name: 'New fee' }).click()
    await expect(page).toHaveURL(/\/configuration\/fee-structures\/new/)
    await expect(page.getByRole('heading', { name: /^New fee for / })).toBeVisible()
  })
})
