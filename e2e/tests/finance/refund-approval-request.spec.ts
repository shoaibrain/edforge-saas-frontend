// Refund approval (FIN-7.4). With approval on for the tenant, a refund above
// the threshold is sent as a refund request instead of refunding; a 403
// REFUND_APPROVAL_REQUIRED from a direct refund turns the dialog into one.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, payment } from '../../fixtures/finance'

const PAID = payment({ id: 'pay-big', receiptNumber: 'RCT-2082-0201', amount: 5000 })

async function openRefund(page: Page) {
  await page.goto('/finance/payments')
  const row = page.getByRole('row').filter({ hasText: 'RCT-2082-0201' })
  await row.getByRole('button', { name: 'Refund Payment' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/reason/i).fill('Fee charged twice')
  return dialog
}

test.describe('Refund approval request (Accountant)', () => {
  test.use({ role: 'Accountant' })
  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('above the threshold the dialog sends a refund request, not a refund', async ({ page }) => {
    const capture = await mockFinanceApi(page, {
      payments: [PAID],
      refundApproval: { refundApprovalEnabled: true, refundApprovalThreshold: 1000 },
    })
    const dialog = await openRefund(page)
    await expect(dialog).toContainText("need another finance user's approval")
    await dialog.getByRole('button', { name: 'Request approval' }).click()

    await expect(page.getByText('Refund request sent for approval')).toBeVisible()
    const writes = capture.writes.filter((w) => /\/refunds?$/.test(new URL(w.url).pathname))
    expect(writes).toHaveLength(1)
    expect(writes[0].url).toMatch(/\/refunds$/)
    expect(writes[0].body).toEqual({ paymentId: 'pay-big', invoiceId: 'inv-1', amount: 5000, reason: 'Fee charged twice' })
  })

  test('at or under the threshold the refund is direct', async ({ page }) => {
    const capture = await mockFinanceApi(page, {
      payments: [PAID],
      refundApproval: { refundApprovalEnabled: true, refundApprovalThreshold: 1000 },
    })
    const dialog = await openRefund(page)
    await dialog.getByLabel(/Refund amount/i).fill('1000')
    await dialog.getByRole('button', { name: /^Refund/ }).last().click()
    await expect.poll(() => capture.writes.filter((w) => w.url.endsWith('/refund')).length).toBe(1)
    expect(capture.writes.some((w) => w.url.endsWith('/refunds'))).toBe(false)
  })

  test('a 403 REFUND_APPROVAL_REQUIRED offers Request approval, prefilled', async ({ page }) => {
    const capture = await mockFinanceApi(page, {
      payments: [PAID],
      refundAnswer: {
        status: 403,
        body: {
          statusCode: 403,
          errorCode: 'FORBIDDEN',
          code: 'REFUND_APPROVAL_REQUIRED',
          message: 'Refunds above 1000 need an approved refund request.',
          params: { amount: 5000, threshold: 1000, currency: 'NPR' },
        },
      },
    })
    const dialog = await openRefund(page)
    await dialog.getByRole('button', { name: 'Refund Payment' }).last().click()
    await expect(dialog.getByRole('alert')).toContainText('nothing was refunded')
    await dialog.getByRole('button', { name: 'Request approval' }).click()
    await expect.poll(() => capture.writes.filter((w) => w.url.endsWith('/refunds')).length).toBe(1)
    expect(capture.writes.find((w) => w.url.endsWith('/refunds'))?.body).toMatchObject({ amount: 5000, reason: 'Fee charged twice' })
  })
})
