// Sprint 11 Phase 1: every payment names its student and what it paid, from
// the server's resolved `targets`. An older API (no `targets`) renders as
// before.

import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, paymentShapes } from '../../fixtures/finance'

const row = (page: import('@playwright/test').Page, receipt: string) =>
  page.getByRole('row').filter({ hasText: receipt })

test.describe('Payment targets on the Payments list', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('names the student and the target for every payment shape', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, {
      payments: [s.previousOnly, s.mixed, s.family, s.voided, s.refunded, s.plain],
    })
    await page.goto('/finance/payments?month=all')

    await expect(row(page, 'RCT-2082-0002')).toContainText('Sita Sharma')
    await expect(row(page, 'RCT-2082-0002')).toContainText(/Previous balance · as of .*2026/)
    await expect(row(page, 'RCT-2082-0003')).toContainText('Aarav Sharma')
    await expect(row(page, 'RCT-2082-0003')).toContainText('INV-2082-0001 + Previous balance')
    await expect(row(page, 'RCT-2082-0004')).toContainText('2 students')
    await expect(row(page, 'RCT-2082-0004')).toContainText('Aarav Sharma, Sita Sharma')
    await expect(row(page, 'RCT-2082-0004')).toContainText('2 invoices')
    await expect(row(page, 'RCT-2082-0005')).toContainText('Sita Sharma')
    await expect(row(page, 'RCT-2082-0005')).toContainText('Previous balance')
    await expect(row(page, 'RCT-2082-0006')).toContainText('Aarav Sharma')
    await expect(row(page, 'RCT-2082-0006')).toContainText('INV-2082-0001')
    await expect(row(page, 'RCT-2082-0001')).toContainText('INV-2082-0001')

    const search = page.getByPlaceholder(/search/i).first()
    await search.fill('Sita')
    await expect(row(page, 'RCT-2082-0002')).toBeVisible()
    await expect(row(page, 'RCT-2082-0004')).toBeVisible()
    await expect(row(page, 'RCT-2082-0001')).toHaveCount(0)
    await search.fill('INV-2082-0002')
    await expect(row(page, 'RCT-2082-0004')).toBeVisible()
    await expect(row(page, 'RCT-2082-0002')).toHaveCount(0)
  })

  test('an older API without targets renders as before', async ({ page }) => {
    const s = paymentShapes({ legacy: true })
    await mockFinanceApi(page, { payments: [s.previousOnly, s.family, s.plain] })
    await page.goto('/finance/payments?month=all')

    await expect(row(page, 'RCT-2082-0001')).toContainText('Aarav Sharma')
    await expect(row(page, 'RCT-2082-0001')).toContainText('INV-2082-0001')
    await expect(row(page, 'RCT-2082-0002')).not.toContainText('Previous balance')
    await expect(row(page, 'RCT-2082-0004')).not.toContainText('2 students')
  })
})

test.describe('Payment targets on the payment detail / receipt page', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('a family receipt names each invoice and student', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.family] })
    await page.goto('/finance/payments/pay-family/receipt')
    const shares = page.getByRole('table')
    await expect(shares).toContainText('Sita Sharma')
    await expect(shares).toContainText('Aarav Sharma')
    await expect(page.getByRole('link', { name: 'Sita Sharma' })).toBeVisible()
  })

  test('a previous-balance receipt shows the as-of day and the student', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.previousOnly] })
    await page.goto('/finance/payments/pay-prev/receipt')
    const shares = page.getByRole('table')
    await expect(shares).toContainText(/Previous balance · as of .*2026/)
    await expect(shares).toContainText('Sita Sharma')
  })

  test('a voided previous-balance payment still names its student', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.voided] })
    await page.goto('/finance/payments/pay-voided/receipt')
    await expect(page.getByText('This payment was voided.')).toBeVisible()
    await expect(page.getByRole('table')).toContainText('Sita Sharma')
  })

  test('a refunded payment shows its invoice and student', async ({ page }) => {
    const s = paymentShapes()
    await mockFinanceApi(page, { payments: [s.refunded] })
    await page.goto('/finance/payments/pay-refunded/receipt')
    await expect(page.getByText('This payment was refunded in full.')).toBeVisible()
    await expect(page.getByRole('table')).toContainText('Aarav Sharma')
  })
})
