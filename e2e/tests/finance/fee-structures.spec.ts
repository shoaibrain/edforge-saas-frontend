// Fee setup. Pins:
//   - a grade's fees, an open one in place with what can be done to it
//   - stopping a fee says first what it does
//   - New fee is a page, not a modal
//   - Print prices shows the page before it prints

import { test, expect } from '../../fixtures/test'
import { mockFinanceApi } from '../../fixtures/finance'

test.describe('Fee setup', () => {
  test.use({ role: 'TenantAdmin' })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page)
    await page.goto('/finance/configuration/fee-structures')
  })

  test('a fee opens in place and stopping it asks first', async ({ page }) => {
    await page.getByRole('button', { name: /Tuition Fee/ }).click()
    await expect(page).toHaveURL(/sel=fee-tuition/)
    await page.getByRole('button', { name: 'Stop charging' }).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('heading', { name: 'Stop charging the Tuition Fee?' })).toBeVisible()
    await sheet.getByRole('button', { name: 'Go back' }).click()
    await expect(sheet).toBeHidden()
  })

  test('Add a fee opens its own page', async ({ page }) => {
    await page.getByRole('button', { name: 'Add a fee' }).click()
    await expect(page).toHaveURL(/\/configuration\/fee-structures\/new/)
    await expect(page.getByRole('heading', { name: /^New fee for / })).toBeVisible()
  })

  test('Print prices shows the page families get', async ({ page }) => {
    await page.getByRole('button', { name: 'Print prices' }).click()
    await expect(page.getByRole('dialog').getByRole('table')).toBeVisible()
  })
})
