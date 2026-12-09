// #717 A3 (M1), S10-02: Finance on a phone. The same band and panels as the
// wide overview, from the year's summary and today's, and the three lists. Runs
// in the phone projects (@phone). On its side the accountant gets the phone
// overview; upright their Today is their Finance overview, so /finance opens
// Today (#765, uprightPhoneRedirect), which reads the same summaries. Remote
// route — requires served remotes.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { dashboardSummary, mockFinanceApi, paymentsSummary, pinSchoolDay } from '../../fixtures/finance'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

const upright = (page: Page) => (page.viewportSize()?.height ?? 0) > 500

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

    if (upright(page)) {
      // The accountant's Today: the counter's count, today's takings, and Needs you.
      await expect(page).toHaveURL(/\/home$/)
      await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
      const glance = page.getByRole('group', { name: 'Today at a glance' })
      await expect(glance).toContainText('9 today')
      await expect(glance).toContainText('NPR 42,000')
      // What is late, from the same owed model (1–30 + 61–90 buckets): 2.1 lakh on 71 invoices.
      await expect(glance).toContainText('LateNPR 2.1 lakh71 invoices')
      await expect(page.getByRole('link', { name: '7 invoices not issued yet' })).toBeVisible()
    } else {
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
    }

    expect(requested.some((p) => /\/payments$/.test(p))).toBe(false)
    expect(requested.some((p) => /\/invoices$/.test(p))).toBe(false)
    expect(requested.some((p) => /\/student-accounts$/.test(p))).toBe(false)
  })

  test('a section row pushes Payments @phone', async ({ page }) => {
    await mockFinanceApi(page, { dashboard })
    await page.goto('/finance')
    // On its side a Finance pages row; upright the Payments tab of the accountant's dock.
    const nav = upright(page) ? page.getByRole('navigation', { name: 'Main' }) : page.getByLabel('Finance pages')
    await nav.getByRole('link', { name: 'Payments', exact: true }).click()
    await expect(page).toHaveURL(/\/finance\/payments/)
    await expect(page.getByRole('heading', { level: 1, name: 'Payments' })).toBeVisible()
  })

  test('meets the phone rules @phone', async ({ page }) => {
    await mockFinanceApi(page, { dashboard })
    await page.goto('/finance')
    if (upright(page)) {
      await expect(page.getByRole('group', { name: 'Today at a glance' })).toBeVisible()
    } else {
      await expect(page.getByRole('region', { name: "This year's billing and what is owed" })).toBeVisible()
    }
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(upright(page) ? page.getByRole('link', { name: 'Find a student' }) : page.getByLabel('Finance pages').getByRole('link'))
  })
})
