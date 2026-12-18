// F-5b: the offline counter. A cash payment taken with no network is kept on
// this device (nothing is posted), Taken says it is queued, and when the
// connection comes back it goes out by itself, once, carrying one
// idempotency key; the Taken screen then says it was sent.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi, SCHOOL_ID } from '../../fixtures/finance'

const URL = '/finance/payments/record?studentId=stu-aarav&studentName=Aarav%20Sharma'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const invoices = [invoice({ id: 'inv-off-1', invoiceNumber: 'INV-2082-0301', amountDue: 4000, grandTotal: 4000, dueDate: '2026-08-01' })]

async function mockAccount(page: Page) {
  await page.route('**/api/finance/schools/*/student-accounts?**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [{ id: 'acc-aarav', studentId: 'stu-aarav', schoolId: SCHOOL_ID, studentName: 'Aarav Sharma', balance: 4000, totalPaid: 0, lastPaymentDate: null, createdAt: '2026-04-14', updatedAt: '2026-04-14' }],
        hasMore: false,
      }),
    }),
  )
}

test.describe('The counter offline (F-5b)', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    // Dev-mode remotes compile on first hit: allow for the cold start.
    test.setTimeout(90_000)
  })

  test('takes cash offline, then sends it once with its key when back online', async ({ page, context }) => {
    const captured = await mockFinanceApi(page, { invoices })
    await mockAccount(page)
    await page.goto(URL)
    const amount = page.getByLabel('Amount received')
    await expect(amount).toBeVisible()
    await amount.fill('4000')

    await context.setOffline(true)
    await expect(page.getByText('Payments you take are kept on this device and sent when you are back online.')).toBeVisible()
    await page.getByRole('button', { name: /^Take .*4,000/ }).click()

    await expect(page.getByText('Queued · the slip prints now, the payment sends when you’re back online')).toBeVisible()
    await expect(page.getByText('Number comes when sent')).toBeVisible()
    await expect(page.getByText('Saved on this phone · sends when online')).toBeVisible()
    const manual = () => captured.writes.filter((w) => w.url.includes('/payments/manual'))
    expect(manual()).toHaveLength(0)

    await context.setOffline(false)
    await expect(page.getByText(/^Sent /)).toBeVisible({ timeout: 15_000 })
    expect(manual()).toHaveLength(1)
    const body = manual()[0]!.body as Record<string, unknown>
    expect(body).toMatchObject({ invoiceId: 'inv-off-1', amount: 4000, gateway: 'cash' })
    expect(String(body.idempotencyKey)).toMatch(UUID)
    expect('currency' in body).toBe(false)

    // Nothing else goes out for it: one payment, one POST.
    await page.waitForTimeout(3_000)
    expect(manual()).toHaveLength(1)
  })
})
