// Payments page tiles (FIN-8.9) read GET /payments/summary, not the loaded
// rows. Before the route is deployed the API answers 403 "Missing
// Authentication Token"; the tiles then fall back to the loaded rows.

import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, payment, paymentsSummary } from '../../fixtures/finance'

const ROWS = [
  payment({ id: 'pay-a', receiptNumber: 'RCT-2082-0201', amount: 5000 }),
  payment({ id: 'pay-b', receiptNumber: 'RCT-2082-0202', amount: 3000, status: 'cancelled' }),
]

test.describe('Payments summary tiles', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('tiles show the school-wide summary', async ({ page }) => {
    const capture = await mockFinanceApi(page, { payments: ROWS })
    const summaryCall = page.waitForRequest((r) => new URL(r.url()).pathname.endsWith('/payments/summary'))
    await page.goto('/finance/payments')
    const req = await summaryCall
    expect(new URL(req.url()).search).toBe('')

    const band = page.getByTestId('payments-summary')
    await expect(band).toHaveAttribute('data-source', 'server')
    await expect(band.getByText('Net collected')).toBeVisible()
    await expect(band.getByText('16 payments, after refunds')).toBeVisible()
    await expect(band.getByText('Received (gross)')).toBeVisible()
    await expect(band.getByText('14 payments', { exact: true })).toBeVisible()
    await expect(band.getByText('2 payments refunded')).toBeVisible()
    await expect(band.getByText('Voided')).toBeVisible()
    await expect(band).not.toContainText('+')
    await expect(page.getByTestId('payments-summary-partial')).toHaveCount(0)
    expect(capture.unmocked.filter((u) => u.includes('/payments/summary'))).toEqual([])
  })

  test('a truncated summary shows the partial-figures notice', async ({ page }) => {
    await mockFinanceApi(page, { payments: ROWS, paymentsSummary: paymentsSummary({ truncated: true }) })
    await page.goto('/finance/payments')
    await expect(page.getByTestId('payments-summary')).toHaveAttribute('data-source', 'server')
    await expect(page.getByTestId('payments-summary-partial')).toContainText('Partial figures')
  })

  test('an API without the summary route falls back to the loaded rows', async ({ page }) => {
    await mockFinanceApi(page, { payments: ROWS, paymentsSummary: 'missing' })
    await page.goto('/finance/payments')

    const band = page.getByTestId('payments-summary')
    await expect(band).toHaveAttribute('data-source', 'loaded-rows')
    await expect(band.getByText('Collected', { exact: true })).toBeVisible()
    await expect(band.getByText('2 payments loaded so far')).toBeVisible()
    await expect(page.getByTestId('payments-summary-error')).toHaveCount(0)
    await expect(page.getByRole('row').filter({ hasText: 'RCT-2082-0201' })).toBeVisible()
  })

  test('a failed summary shows an error with a retry', async ({ page }) => {
    await mockFinanceApi(page, { payments: ROWS })
    let fail = true
    await page.route('**/api/finance/schools/*/payments/summary**', (route) =>
      fail
        ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'boom' }) })
        : route.fallback(),
    )
    await page.goto('/finance/payments')

    const alert = page.getByTestId('payments-summary-error')
    await expect(alert).toBeVisible({ timeout: 15_000 })
    await expect(alert).toContainText("Couldn't load the payment totals.")
    fail = false
    await alert.getByRole('button', { name: 'Retry' }).click()
    await expect(page.getByTestId('payments-summary')).toHaveAttribute('data-source', 'server')
  })
})
