// The new Finance overview on a phone, behind its page switch (asSampleTenant). An organization admin keeps it
// there; an accountant's phone opens Today, which overview-phone.spec.ts covers.

import { test, expect } from '../../fixtures/test'
import { asSampleTenant } from '../../fixtures/sample-flags'
import { dashboardSummary, mockFinanceApi, paymentsSummary, pinSchoolDay } from '../../fixtures/finance'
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

test.describe('The new Finance overview on a phone — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await pinSchoolDay(page)
  })

  test('reads the year and what is still to come from summaries @phone', async ({ page }) => {
    await mockFinanceApi(page, { dashboard, paymentsSummary: paymentsSummary({ netCollected: 42000, totalCount: 9, completed: { count: 9, amount: 42000 }, partiallyRefunded: { count: 0, amount: 0, refundedAmount: 0, netAmount: 0 }, refunded: { count: 0, amount: 0 } }) })
    await asSampleTenant(page)
    await page.goto('/finance')
    await expect(page.getByRole('heading', { level: 1, name: 'Finance' })).toBeVisible()
    // Owed = not due 4.8 lakh + late 2.1 lakh (the 1–30 and 61–90 buckets), from the owed model (S3-08).
    await expect(page.getByTestId('figure-owed')).toHaveAttribute('data-value', '690000')
    // Paid so far by value: 14.6 of 21.5 = 68 %.
    await expect(page.getByTestId('figure-paidSoFar')).toHaveAttribute('data-value', '68')
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('link', { name: 'Take payment' }))
  })
})
