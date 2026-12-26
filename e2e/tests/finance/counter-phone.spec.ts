// Wave M2 (#717 spec §5.2): a cashier records a payment on a phone in one
// screen and hands the receipt over. Runs in the phone-portrait and
// phone-landscape projects (@phone). Remote route — requires served remotes.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi, SCHOOL_ID } from '../../fixtures/finance'
import { expectFieldFontSize, expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

const URL = '/finance/payments/record?studentId=stu-aarav&studentName=Aarav%20Sharma'
const invoices = [
  invoice({ id: 'inv-m2-1', invoiceNumber: 'INV-2082-0201', amountDue: 4000, grandTotal: 4000, dueDate: '2026-08-01' }),
  invoice({ id: 'inv-m2-2', invoiceNumber: 'INV-2082-0202', amountDue: 3500, grandTotal: 3500, dueDate: '2099-12-01' }),
]

async function mockAccount(page: Page, lastPaymentDate: string | null = null) {
  await page.route('**/api/finance/schools/*/student-accounts?**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [{ id: 'acc-aarav', studentId: 'stu-aarav', schoolId: SCHOOL_ID, studentName: 'Aarav Sharma', balance: 7500, totalPaid: 0, lastPaymentDate, createdAt: '2026-04-14', updatedAt: '2026-04-14' }],
        hasMore: false,
      }),
    }),
  )
}

test.describe('The counter on a phone', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    // Dev-mode MF remotes compile on first hit — allow for the cold start.
    test.setTimeout(60_000)
  })

  test('records a payment in one screen and offers the receipt to share @phone', async ({ page }) => {
    const captured = await mockFinanceApi(page, { invoices })
    await mockAccount(page)
    await page.goto(URL)

    await expect(page.getByRole('heading', { level: 1, name: 'Take a payment' })).toBeVisible()
    await page.getByLabel('Amount received').fill('4000')
    await page.getByRole('button', { name: 'Record NPR 4,000 in cash' }).click()

    await expect(page.getByText('received in cash from Aarav Sharma')).toBeVisible()
    await expect(page.getByText(/Receipt RCT-2082-0042/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Share on Viber or WhatsApp' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Next student' })).toBeVisible()

    const write = captured.writes.find((w) => w.url.includes('/payments/manual'))
    expect(write?.body).toMatchObject({ invoiceId: 'inv-m2-1', amount: 4000, gateway: 'cash' })
    expect((write?.body as Record<string, unknown>).idempotencyKey).toBeTruthy()
  })

  test('meets the phone rules: no table, no sideways scroll, 16px fields, 44px record button @phone', async ({ page }) => {
    await mockFinanceApi(page, { invoices })
    await mockAccount(page)
    await page.goto(URL)
    await expect(page.getByLabel('Amount received')).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectFieldFontSize(page)
    await expectTapTargets(page.getByRole('button', { name: /^Record/ }))
  })

  test('at 320 wide with 32px text the name and the amount owed do not overlap @phone', async ({ page }) => {
    await mockFinanceApi(page, { invoices })
    await mockAccount(page)
    await page.setViewportSize({ width: 320, height: 700 })
    await page.goto(URL)
    await expect(page.getByLabel('Amount received')).toBeVisible()
    await page.addStyleTag({ content: 'html { font-size: 32px !important }' })
    const row = page.getByRole('region', { name: 'Who is paying' })
    const name = (await row.getByText('Aarav Sharma', { exact: true }).boundingBox())!
    const owed = (await row.getByText('NPR 4,000', { exact: true }).boundingBox())!
    const apart = name.x + name.width <= owed.x || name.y + name.height <= owed.y
    expect(apart).toBe(true)
    await page.screenshot({ path: '/tmp/shots/counter-320.png' })
  })

  test('warns when the student already paid today, from the account alone @phone', async ({ page }) => {
    await mockFinanceApi(page, { invoices })
    await mockAccount(page, new Date().toISOString())
    await page.goto(URL)
    await expect(page.getByText(/A payment was already recorded for Aarav Sharma today/)).toBeVisible()
  })
})
