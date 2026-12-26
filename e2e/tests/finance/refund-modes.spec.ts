// Refund modes (FIN-5.8). With charge adjustments on, the refund dialog offers
// "Return money" (default; the amount becomes due again) and "Price reduced"
// (the charge comes down; nothing becomes due). Price reduced is for a payment
// on a single invoice only, and only for the Principal or a TenantAdmin (a
// concession); a 404 CHARGE_ADJUSTMENTS_DISABLED withdraws it.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, payment, pinSchoolDay } from '../../fixtures/finance'

const SINGLE = payment({ id: 'pay-single', receiptNumber: 'RCT-2082-0101', amount: 5000 })
const FAMILY = payment({
  id: 'pay-family',
  receiptNumber: 'RCT-2082-0102',
  amount: 8000,
  invoiceId: null,
  applications: [
    { targetType: 'invoice', invoiceId: 'inv-1', amount: 5000 },
    { targetType: 'invoice', invoiceId: 'inv-2', amount: 3000 },
  ],
})

async function openRefund(page: Page, receipt: string) {
  await pinSchoolDay(page, '2026-06-01')
  await page.goto('/finance/payments?show=today')
  await page.getByRole('row').filter({ hasText: receipt }).click()
  await page.getByRole('button', { name: 'Refund', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/reason/i).fill('Discount agreed after payment')
  return dialog
}

test.describe('Refund modes (Principal)', () => {
  test.use({ role: 'Principal' })
  test.skip(process.env.PUBLIC_FINANCE_CHARGE_ADJUSTMENTS !== 'true', 'Charge adjustments are off in this build.')

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('defaults to Return money; Price reduced sends mode with an idempotency key', async ({ page }) => {
    const capture = await mockFinanceApi(page, { payments: [SINGLE, FAMILY] })
    const refunds = () => capture.writes.filter((w) => w.url.endsWith('/refund')).map((w) => w.body ?? {})
    const dialog = await openRefund(page, 'RCT-2082-0101')

    await expect(dialog.getByRole('radio', { name: /^Return money/ })).toBeChecked()
    await expect(dialog).toContainText('becomes due again')
    await expect(dialog).toContainText('nothing becomes due')

    await dialog.getByRole('radio', { name: /^Price reduced/ }).check()
    await dialog.getByRole('button', { name: 'Refund payment' }).click()

    await expect.poll(() => refunds().length).toBe(1)
    expect(refunds()[0]).toMatchObject({ amount: 5000, reason: 'Discount agreed after payment', mode: 'price_reduced' })
    expect(refunds()[0].idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
  })

  test('a payment over several invoices cannot lower the charge', async ({ page }) => {
    await mockFinanceApi(page, { payments: [SINGLE, FAMILY] })
    const dialog = await openRefund(page, 'RCT-2082-0102')
    await expect(dialog.getByRole('radio', { name: /^Price reduced/ })).toBeDisabled()
    await expect(dialog).toContainText('Only for a payment made against a single invoice')
  })

  test('404 CHARGE_ADJUSTMENTS_DISABLED explains and withdraws the option', async ({ page }) => {
    await mockFinanceApi(page, {
      payments: [SINGLE, FAMILY],
      refundAnswer: { status: 404, body: { code: 'CHARGE_ADJUSTMENTS_DISABLED', message: 'Refunds that lower the charge are not enabled.' } },
    })
    const dialog = await openRefund(page, 'RCT-2082-0101')
    await dialog.getByRole('radio', { name: /^Price reduced/ }).check()
    await dialog.getByRole('button', { name: 'Refund payment' }).click()

    await expect(dialog.getByRole('alert')).toContainText('not turned on for this school')
    await expect(dialog.getByRole('radio')).toHaveCount(0)
    await expect(dialog).toContainText('becomes due again')
  })
})

test.describe('Refund modes (Accountant)', () => {
  test.use({ role: 'Accountant' })
  test.skip(process.env.PUBLIC_FINANCE_CHARGE_ADJUSTMENTS !== 'true', 'Charge adjustments are off in this build.')

  test('price reduced is shown but disabled, with who can do it', async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page, { payments: [SINGLE, FAMILY] })
    const dialog = await openRefund(page, 'RCT-2082-0101')
    await expect(dialog.getByRole('radio', { name: /^Return money/ })).toBeChecked()
    await expect(dialog.getByRole('radio', { name: /^Price reduced/ })).toBeDisabled()
    await expect(dialog).toContainText("Only the school's Principal or a tenant administrator can lower a charge")
  })
})
