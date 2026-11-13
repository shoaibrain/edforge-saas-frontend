// Adjust charge (FIN-5.9). The invoice page shows what lowered the charge
// (amountCredited in the summary band, each adjustment in the timeline). The
// Principal can lower an issued charge with a reason; an Accountant cannot.

import type { Page, Route } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi } from '../../fixtures/finance'

const ISSUED = invoice({
  id: 'inv-31',
  invoiceNumber: 'INV-2082-0031',
  status: 'issued',
  grandTotal: 5000,
  amountPaid: 0,
  amountCredited: 500,
  amountDue: 4500,
  adjustments: [
    {
      id: 'adj-1',
      amount: 500,
      reason: 'Sibling discount',
      source: 'charge_adjustment',
      createdAt: '2026-06-02T05:00:00.000Z',
      createdBy: 'e2e-principal',
    },
  ],
})

async function mockAdjustments(page: Page, answer: { status: number; body: Record<string, unknown> }) {
  const posts: Array<Record<string, unknown>> = []
  await page.route('**/api/finance/schools/*/invoices/*/adjustments', (route: Route) => {
    posts.push(route.request().postDataJSON() as Record<string, unknown>)
    return route.fulfill({ status: answer.status, contentType: 'application/json', body: JSON.stringify(answer.body) })
  })
  return posts
}

test.describe('Adjust charge (Principal)', () => {
  test.use({ role: 'Principal' })
  test.skip(process.env.PUBLIC_FINANCE_CHARGE_ADJUSTMENTS === 'false', 'Charge adjustments are off in this build.')

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page, { invoices: [ISSUED] })
  })

  test('shows the reduction and lowers the charge with a reason and a key', async ({ page }) => {
    const posts = await mockAdjustments(page, { status: 201, body: { ...ISSUED, amountCredited: 800, amountDue: 4200 } })
    await page.goto('/finance/invoices/inv-31')

    await expect(page.getByText('Charge reduced by NPR 500.00').first()).toBeVisible()
    await expect(page.getByText('Sibling discount', { exact: false }).first()).toBeVisible()

    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Adjust charge' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('No money is refunded')
    await dialog.getByLabel(/Reduce the charge by/).fill('300')
    await dialog.getByLabel(/Reason/).fill('Scholarship agreed')
    await dialog.getByRole('button', { name: 'Reduce charge' }).click()

    await expect.poll(() => posts.length).toBe(1)
    expect(posts[0]).toMatchObject({ amount: 300, reason: 'Scholarship agreed' })
    expect(posts[0].idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
    await expect(dialog).toHaveCount(0)
  })

  test('more than is due is refused with the server figure', async ({ page }) => {
    await mockAdjustments(page, { status: 400, body: { code: 'ADJUSTMENT_EXCEEDS_AMOUNT_DUE', params: { amount: 4000, amountDue: 3800 } } })
    await page.goto('/finance/invoices/inv-31')
    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Adjust charge' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/Reduce the charge by/).fill('4000')
    await dialog.getByLabel(/Reason/).fill('Scholarship agreed')
    await dialog.getByRole('button', { name: 'Reduce charge' }).click()
    await expect(dialog.getByRole('alert')).toContainText('NPR 3,800.00')
  })
})

test.describe('Adjust charge (Accountant)', () => {
  test.use({ role: 'Accountant' })

  test('an Accountant sees the reduction but has no Adjust charge action', async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page, { invoices: [ISSUED] })
    await page.goto('/finance/invoices/inv-31')
    await expect(page.getByText('Charge reduced by NPR 500.00').first()).toBeVisible()
    await page.getByRole('button', { name: 'More actions' }).click()
    await expect(page.getByRole('menuitem', { name: 'Cancel Invoice' })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: 'Adjust charge' })).toHaveCount(0)
  })
})
