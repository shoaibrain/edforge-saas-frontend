/**
 * After paying online a parent sees the amount, the bill and the date. A payment the school hasn't confirmed
 * says so and offers no way to pay again: the server answers `failed` for it with the payment still pending.
 */
import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

test.use({ role: 'Parent', viewport: { width: 320, height: 800 }, hasTouch: true })

function verified(status: 'completed' | 'failed', paymentStatus: 'completed' | 'pending' | 'failed') {
  const done = paymentStatus === 'completed'
  return {
    status,
    payment: { id: 'pay-1', schoolId: 'school-1', invoiceId: 'inv-1', amount: 14000, currency: 'NPR', gateway: 'esewa', status: paymentStatus, paidAt: done ? '2026-10-12T08:30:00Z' : null, receiptNumber: done ? 'R-1216' : null },
    invoice: { id: 'inv-1', invoiceNumber: 'INV-2027-0002', status: done ? 'paid' : 'overdue', amountDue: done ? 0 : 14000, grandTotal: 14000 },
    receipt: null,
  }
}

async function land(page: Page, json: unknown) {
  await page.route('**/finance/payments/verify/**', (route) => route.fulfill({ json }))
  await page.goto('/payments/callback?sessionId=s-1')
}

test('a confirmed payment shows the amount, the bill and the date, and stays on the page', async ({ page }) => {
  await land(page, verified('completed', 'completed'))
  const main = page.locator('main')
  await expect(main.getByText('NPR 14,000.00').first()).toBeVisible()
  await expect(main.getByText('INV-2027-0002')).toBeVisible()
  // The school's own calendar: this one counts in Bikram Sambat.
  await expect(main.getByText('26 Ashwin 2083', { exact: false })).toBeVisible()
  await expect(main.getByRole('heading', { name: 'Pay fees' })).toBeVisible()
  await expect(main.getByRole('status')).toHaveText('Paid by eSewa. Receipt R-1216.')
  await expect(page.getByRole('button', { name: 'Save PDF' })).toBeVisible()

  // The page used to move on to a receipt address no parent can open.
  await page.waitForTimeout(2500)
  await expect(page).toHaveURL(/payments\/callback/)
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page).toHaveURL(/parent-portal\/fees/)
})

test('a payment still being confirmed says not to pay again and offers no way to', async ({ page }) => {
  await land(page, verified('failed', 'pending'))
  await expect(page.getByText('Please don’t pay again.')).toBeVisible()
  await expect(page.getByText('The school is still confirming this payment.')).toBeVisible()
  await expect(page.getByText('INV-2027-0002')).toBeVisible()
  await expect(page.getByText('Payment Failed')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /try again|pay/i })).toHaveCount(0)
})

test('a payment that failed does not promise that nothing was taken', async ({ page }) => {
  await land(page, verified('failed', 'failed'))
  await expect(page.getByText('Payment Failed')).toBeVisible()
  await expect(page.getByText(/If money left your account, don’t pay again/)).toBeVisible()
  await expect(page.getByText(/No amount was charged/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Return to Invoices' })).toBeVisible()
  await expect(page.getByRole('button', { name: /try again|pay/i })).toHaveCount(0)
})

test('at twice the text size every amount of a confirmed payment stays on screen', async ({ page }) => {
  await land(page, { ...verified('completed', 'completed'), payment: { ...verified('completed', 'completed').payment, amount: 12345678 } })
  await expect(page.getByRole('button', { name: 'Done' })).toBeVisible()
  await page.addStyleTag({ content: 'html { font-size: 200% !important }' })
  for (const amount of await page.locator('main').getByText('NPR 1,23,45,678.00').all()) {
    const box = (await amount.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
    expect(await amount.evaluate((n) => getComputedStyle(n).display === 'inline' || n.scrollWidth <= n.clientWidth + 1)).toBe(true)
  }
})

test('a payment being confirmed is checked again and then shows as paid', async ({ page }) => {
  let checks = 0
  await page.route('**/finance/payments/verify/**', (route) => {
    checks += 1
    return route.fulfill({ json: checks === 1 ? verified('failed', 'pending') : verified('completed', 'completed') })
  })
  await page.clock.install()
  await page.goto('/payments/callback?sessionId=s-1')
  await expect(page.getByText('Please don’t pay again.')).toBeVisible()
  await page.clock.fastForward(16_000)
  await expect(page.getByRole('status')).toHaveText('Paid by eSewa. Receipt R-1216.')
})
