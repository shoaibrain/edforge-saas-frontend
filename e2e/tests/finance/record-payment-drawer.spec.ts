// Record-payment drawer (FIN-3.5). Pins the F-11 scenario seen live: the first
// submit times out after the server has committed it, the cashier edits the
// amount and records again. The edited request must go out under a NEW key,
// and the success panel must show what the server recorded.

import type { Route } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi, payment } from '../../fixtures/finance'

test.describe('Record-payment drawer (Accountant)', () => {
  test.use({ role: 'Accountant' })

  test('a timed-out submit, an edited amount: new key, and the panel shows the server amount @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page, { invoices: [invoice()] })

    const posts: Array<{ amount: number; idempotencyKey: string }> = []
    await page.route('**/api/finance/schools/*/payments/manual', async (route: Route) => {
      const body = route.request().postDataJSON() as { amount: number; idempotencyKey: string }
      posts.push({ amount: body.amount, idempotencyKey: body.idempotencyKey })
      if (posts.length === 1) return route.abort('timedout')
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(payment({ id: 'pay-2', receiptNumber: 'RCT-2082-0043', amount: body.amount, invoiceId: 'inv-1' })),
      })
    })

    await page.goto('/finance/invoices/inv-1')
    await page.getByRole('button', { name: 'Record Payment' }).first().click()

    const amount = page.getByLabel('Amount received')
    await amount.fill('600')
    await page.getByRole('button', { name: /^Record .*600/ }).click()
    await expect(page.getByRole('alert')).toBeVisible()

    await amount.fill('1000')
    await page.getByRole('button', { name: /^Record .*1,000/ }).click()

    // The success panel, not the toast: the server's amount and receipt.
    const drawer = page.getByRole('dialog', { name: 'Record Payment' })
    await expect(drawer.getByText('RCT-2082-0043', { exact: true })).toBeVisible()
    await expect(drawer.getByText('NPR 1,000.00')).toBeVisible()
    expect(posts.map((p) => p.amount)).toEqual([600, 1000])
    expect(posts[1].idempotencyKey).not.toBe(posts[0].idempotencyKey)
  })
})
