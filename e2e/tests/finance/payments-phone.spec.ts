// #717 A3 (M2, I3): Payments on a phone, grouped by day with day totals; a
// row pushes its receipt, whose More menu voids it through the one alert.
// Runs in the phone projects (@phone). Remote route — requires served
// remotes. Written for the slice; not yet run in CI.

import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, payment } from '../../fixtures/finance'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

const today = new Date().toISOString()
const payments = [
  payment({ id: 'pay-a', receiptNumber: 'RCT-2082-0101', amount: 8000, paidAt: today, createdAt: today }),
  payment({ id: 'pay-b', receiptNumber: 'RCT-2082-0102', amount: 3000, paidAt: today, createdAt: today, status: 'cancelled', metadata: { voidedAt: today } }),
]

test.describe('Payments on a phone', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('lists the payments by day with the day total, voided rows neutral @phone', async ({ page }) => {
    await mockFinanceApi(page, { payments })
    await page.goto('/finance/payments')
    await expect(page.getByRole('heading', { level: 1, name: 'Payments' })).toBeVisible()
    const day = page.getByRole('region', { name: /Today/ })
    await expect(day).toContainText('NPR 8,000')
    await expect(day.getByText('Voided')).toBeVisible()
    await expectNoTable(page)
  })

  test('meets the phone rules @phone', async ({ page }) => {
    await mockFinanceApi(page, { payments })
    await page.goto('/finance/payments')
    await expect(page.getByRole('heading', { level: 1, name: 'Payments' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('button', { name: /Filters/ }))
  })
})

// The server lets the principal void with money approvals off; the receipt offers it under "Something wrong?".
test.describe('Payments on a phone, Principal', () => {
  test.use({ role: 'Principal' })

  test('a row pushes its receipt, and the receipt voids through the alert @phone', async ({ page }) => {
    const captured = await mockFinanceApi(page, { payments })
    await page.goto('/finance/payments')
    await page.getByRole('link', { name: /RCT-2082-0101/ }).click()
    await expect(page).toHaveURL(/\/finance\/payments\/pay-a\/receipt/)

    await page.getByRole('button', { name: /^Void/ }).click()
    const alert = page.getByRole('alertdialog')
    await expect(alert).toContainText('This can\'t be undone.')
    const confirm = alert.getByRole('button', { name: 'Void receipt' })
    await expect(confirm).toBeDisabled()
    await alert.getByRole('textbox', { name: 'Reason' }).fill('Wrong student')
    await confirm.click()
    await expect.poll(() => captured.writes.some((w) => w.url.includes('/void'))).toBe(true)
  })
})
