// #717 A3 (M1): Finance on a phone. Three server summaries, collected as an
// amount of billed (never a percentage), today's total, what needs you, and
// the three lists. Runs in the phone projects (@phone). Remote route —
// requires served remotes. Written for the slice; not yet run in CI.

import { test, expect } from '../../fixtures/test'
import { dashboardSummary, mockFinanceApi, paymentsSummary } from '../../fixtures/finance'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

const dashboard = dashboardSummary({
  totalInvoiced: 2150000,
  totalCollected: 1460000,
  outstanding: 690000,
  draftTotals: { count: 7, amount: 42000 },
  pastDuePartiallyPaid: { count: 0, amount: 0 },
  agingReport: [
    { label: 'Current', minDays: 0, maxDays: 0, count: 120, amount: 480000 },
    { label: '1-30 days', minDays: 1, maxDays: 30, count: 30, amount: 90000 },
    { label: '61-90 days', minDays: 61, maxDays: 90, count: 41, amount: 120000 },
  ],
})

test.describe('Finance overview on a phone', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('shows the year as amounts, today, and what needs you, from summaries only @phone', async ({ page }) => {
    const requested: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/api/finance/')) requested.push(new URL(r.url()).pathname)
    })
    await mockFinanceApi(page, { dashboard, paymentsSummary: paymentsSummary({ netCollected: 42000, completed: { count: 9, amount: 42000 }, partiallyRefunded: { count: 0, amount: 0, refundedAmount: 0, netAmount: 0 }, refunded: { count: 0, amount: 0 } }) })
    await page.goto('/finance')

    await expect(page.getByRole('heading', { level: 1, name: 'Finance' })).toBeVisible()
    const year = page.getByRole('region', { name: 'Collected this year' })
    await expect(year).toContainText('of NPR 21.5 lakh billed')
    await expect(year).not.toContainText('%')
    await expect(page.getByRole('link', { name: /Today.*9 payments/ })).toBeVisible()
    // One late threshold on both orientations (S3-09): the 61–90 bucket's 41 invoices.
    await expect(page.getByRole('link', { name: '41 invoices late more than 30 days' })).toBeVisible()
    await expect(page.getByRole('link', { name: '7 invoices not issued yet' })).toBeVisible()

    expect(requested.some((p) => /\/payments$/.test(p))).toBe(false)
    expect(requested.some((p) => /\/invoices$/.test(p))).toBe(false)
    expect(requested.some((p) => /\/student-accounts$/.test(p))).toBe(false)
  })

  test('a section row pushes Payments @phone', async ({ page }) => {
    await mockFinanceApi(page, { dashboard })
    await page.goto('/finance')
    await page.getByRole('link', { name: 'Payments', exact: true }).click()
    await expect(page).toHaveURL(/\/finance\/payments/)
    await expect(page.getByRole('heading', { level: 1, name: 'Payments' })).toBeVisible()
  })

  test('meets the phone rules @phone', async ({ page }) => {
    await mockFinanceApi(page, { dashboard })
    await page.goto('/finance')
    await expect(page.getByRole('region', { name: 'Collected this year' })).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('link', { name: 'Take a payment' }))
  })
})
