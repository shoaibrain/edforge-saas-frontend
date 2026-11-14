// Finance overview (FIN-8.10): "Invoiced outstanding" (dashboard summary,
// invoices only) and "Account balances (incl. previous dues)" (Student
// Accounts summary) are labelled apart, and a truncated read says so.

import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, dashboardSummary } from '../../fixtures/finance'

test.describe('Finance overview — outstanding figures', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('labels invoiced outstanding and account balances separately', async ({ page }) => {
    await mockFinanceApi(page, { dashboard: dashboardSummary({ outstandingSource: 'invoices', truncated: false }) })
    await page.goto('/finance')
    const kpis = page.getByTestId('finance-overview-kpis')
    await expect(kpis.getByText('Invoiced outstanding')).toBeVisible()
    await expect(kpis.getByText('Account balances (incl. previous dues)')).toBeVisible()
    await expect(kpis.getByText('7 accounts with a balance, as of now')).toBeVisible()
    await expect(page.getByTestId('finance-overview-partial')).toHaveCount(0)
  })

  test('a truncated dashboard shows the partial-figures notice', async ({ page }) => {
    await mockFinanceApi(page, { dashboard: dashboardSummary({ outstandingSource: 'invoices', truncated: true }) })
    await page.goto('/finance')
    await expect(page.getByTestId('finance-overview-partial')).toContainText('Partial figures')
  })
})
