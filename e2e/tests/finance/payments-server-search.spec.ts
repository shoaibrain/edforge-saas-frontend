// Sprint 11 Phase 2: Payments search is the server's. A payment that exists
// only on the last server page is found on the first response, without
// pressing Next, and a voided or refunded payment has View receipt.

import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, payment, paymentShapes } from '../../fixtures/finance'

const row = (page: import('@playwright/test').Page, receipt: string) =>
  page.getByRole('row').filter({ hasText: receipt })

function roster(): Record<string, unknown>[] {
  const rows = Array.from({ length: 119 }, (_, i) =>
    payment({
      id: `pay-${i}`,
      receiptNumber: `RCT-2082-${String(i + 100).padStart(4, '0')}`,
      studentName: `Aarav Sharma ${i}`,
      invoiceNumber: `INV-2082-${String(i + 100).padStart(4, '0')}`,
    }),
  )
  // Only on the third (last) server page of 50.
  rows.push(
    payment({ id: 'pay-late', receiptNumber: 'RCT-2082-0999', studentName: 'Yogesh Thapa', invoiceNumber: 'INV-2082-0999' }),
  )
  return rows
}

test.describe('Payments: server search', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('finds a payment that is only on the last server page @smoke', async ({ page }) => {
    await mockFinanceApi(page, { payments: roster(), paymentsPageSize: 50 })
    const listRequests: URL[] = []
    page.on('request', (req) => {
      const url = new URL(req.url())
      if (/\/finance\/schools\/[^/]+\/payments$/.test(url.pathname)) listRequests.push(url)
    })
    await page.goto('/finance/payments')
    await expect(row(page, 'RCT-2082-0100')).toBeVisible()
    await expect(row(page, 'RCT-2082-0999')).toHaveCount(0)

    await page.getByPlaceholder(/search/i).first().fill('Yogesh')

    await expect(row(page, 'RCT-2082-0999')).toBeVisible()
    await expect(row(page, 'RCT-2082-0999')).toContainText('Yogesh Thapa')
    await expect(page.getByText('Showing 1-1 of 1 results')).toBeVisible()
    expect(listRequests.some((u) => u.searchParams.get('search') === 'Yogesh')).toBe(true)
    // The server answered the search; the client did not walk the cursor.
    expect(listRequests.filter((u) => u.searchParams.get('search') === 'Yogesh' && u.searchParams.get('cursor'))).toHaveLength(0)
    await expect(page).toHaveURL(/[?&]q=Yogesh/)
  })

  test('voided and refunded payments have View receipt, which shows the receipt with its state', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.voided, s.refunded, s.plain] })
    await page.goto('/finance/payments')

    for (const receipt of ['RCT-2082-0005', 'RCT-2082-0006', 'RCT-2082-0001']) {
      await expect(row(page, receipt).getByRole('button', { name: /view receipt/i })).toBeVisible()
    }
    await row(page, 'RCT-2082-0005').getByRole('button', { name: /view receipt/i }).click()
    await expect(page).toHaveURL(/\/finance\/payments\/pay-voided\/receipt/)
    await expect(page.getByText('This payment was voided.')).toBeVisible()
    await expect(page.getByText(/kept for the record/)).toBeVisible()
  })
})
