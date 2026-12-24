// #717 A3 (M1), S10-02: Finance on a phone. The same band and panels as the
// wide overview, from the year's summary and today's, and the three lists. Runs
// in the phone projects (@phone), upright or on its side. An accountant's
// Today is their Finance overview, so /finance opens Today (#765,
// phoneRedirect), which reads the same summaries; an organization admin gets
// the phone overview. Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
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

test.describe('Finance overview on a phone', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    // The year's figures are read against the school's today, inside the year.
    await pinSchoolDay(page)
  })

  test('shows the year as amounts, today, and what needs you, from summaries only @phone', async ({ page }) => {
    const requested: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/api/finance/')) requested.push(new URL(r.url()).pathname)
    })
    await mockFinanceApi(page, { dashboard, paymentsSummary: paymentsSummary({ netCollected: 42000, completed: { count: 9, amount: 42000 }, partiallyRefunded: { count: 0, amount: 0, refundedAmount: 0, netAmount: 0 }, refunded: { count: 0, amount: 0 } }) })
    await page.goto('/finance')

    // The accountant's Today: the counter's count, today's takings, and Needs you.
    await expect(page).toHaveURL(/\/home$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
    const glance = page.getByRole('group', { name: 'Today at a glance' })
    await expect(glance).toContainText('9 today')
    await expect(glance).toContainText('NPR 42,000')
    // What is late, from the same owed model (1–30 + 61–90 buckets): 2.1 lakh on 71 invoices.
    await expect(glance).toContainText('LateNPR 2.1 lakh71 invoices')
    await expect(page.getByRole('link', { name: '7 invoices not issued yet' })).toBeVisible()

    expect(requested.some((p) => /\/payments$/.test(p))).toBe(false)
    expect(requested.some((p) => /\/invoices$/.test(p))).toBe(false)
    expect(requested.some((p) => /\/student-accounts$/.test(p))).toBe(false)
  })

  // The design's accountant dock is Today, Counter, Accounts, Calendar (#1511): Payments is not in it.
  test('the dock’s Accounts place opens Accounts @phone', async ({ page }) => {
    await mockFinanceApi(page, { dashboard })
    await page.goto('/finance')
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Accounts', exact: true }).click()
    await expect(page).toHaveURL(/\/finance\/accounts/)
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached()
  })

  test('meets the phone rules @phone', async ({ page }) => {
    await mockFinanceApi(page, { dashboard })
    await page.goto('/finance')
    await expect(page.getByRole('group', { name: 'Today at a glance' })).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('link', { name: 'Find a student' }))
  })
})

test.describe('Finance overview on a phone — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await pinSchoolDay(page)
  })

  test('the band reads the year as amounts and today from summaries @phone', async ({ page }) => {
    await mockFinanceApi(page, { dashboard, paymentsSummary: paymentsSummary({ netCollected: 42000, completed: { count: 9, amount: 42000 }, partiallyRefunded: { count: 0, amount: 0, refundedAmount: 0, netAmount: 0 }, refunded: { count: 0, amount: 0 } }) })
    await page.goto('/finance')
    await expect(page.getByRole('heading', { level: 1, name: 'Finance' })).toBeVisible()
    const band = page.getByRole('region', { name: "This year's billing and what is owed" })
    // Owed = not due 4.8 lakh + late 2.1 lakh (the 1–30 and 61–90 buckets), from the owed model (S3-08).
    await expect(page.getByRole('figure', { name: /^Owed NPR 6\.9 lakh/ })).toBeVisible()
    // Paid so far by value: 14.6 of 21.5 = 68 %.
    await expect(page.getByTestId('figure-paidSoFar')).toHaveAttribute('data-value', '68')
    // Late: 71 invoices (30 + 41), 41 of them over 60 days.
    await expect(band).toContainText('71invoices')
    await expect(band).toContainText('41 over 60 days')
    await expect(band).toContainText('7drafts')
    await expect(page.getByRole('region', { name: /^Today NPR 42,000/ })).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
  })
})
