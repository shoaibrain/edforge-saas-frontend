/**
 * The vice principal reads money and never acts on it (finance rights table,
 * F-E3 from live UAT): no Bill students or Take a payment on the overview, the
 * account or the student's record.
 */
import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi } from '../../fixtures/finance'

test.use({ role: 'VicePrincipal' })

for (const path of ['/finance', '/finance/accounts']) {
  test(`${path} offers the vice principal no money action`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(page.getByRole('link', { name: /Bill students|Take a payment/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Bill students|Take a payment/ })).toHaveCount(0)
  })
}

test('an invoice offers the vice principal no money action', async ({ page }) => {
  await mockFinanceApi(page, { invoices: [invoice({ id: 'inv-1', amountDue: 2000 })] })
  await page.goto('/finance/invoices/inv-1')
  await expect(page.getByRole('heading', { level: 1, name: /INV-/ })).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(page.getByRole('button', { name: /Take a payment|Record payment|Record the first payment|Send reminder/i })).toHaveCount(0)
})
