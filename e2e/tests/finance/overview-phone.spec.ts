// F-3: the Finance overview on a phone (review screen finance-overview-home).
// An accountant's /finance opens this overview, as it does for an organization
// admin; it is no longer sent to the shell's Today. Runs in the phone projects
// (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { SCHOOL_DAY, dashboardSummary, mockFinanceApi, pinSchoolDay } from '../../fixtures/finance'
import { expectNoHorizontalOverflow, expectNoTable } from '../../fixtures/hig'

const dashboard = dashboardSummary({
  totalInvoiced: 2150000,
  totalCollected: 1460000,
  outstanding: 690000,
  agingReport: [
    { label: 'Current', minDays: 0, maxDays: 0, count: 120, amount: 480000 },
    { label: '1-30 days', minDays: 1, maxDays: 30, count: 30, amount: 90000 },
    { label: '61-90 days', minDays: 61, maxDays: 90, count: 41, amount: 120000 },
  ],
  cashToday: { date: SCHOOL_DAY, total: 42000, paymentCount: 9, byMethod: { cash: 30000, esewa: 12000 }, lastPaymentAt: null },
})

test.describe('Finance overview on a phone — accountant', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await pinSchoolDay(page)
  })

  test('/finance opens the overview with their own drawer, not the Today page @phone', async ({ page }) => {
    await mockFinanceApi(page, { dashboard })
    await page.goto('/finance')
    await expect(page).toHaveURL(/\/finance$/)
    await expect(page.getByRole('region', { name: 'Your drawer' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Families to call first' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Usual jobs' }).getByRole('link', { name: 'Take payment' })).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
  })

  test('the dock’s Payments place pushes Payments @phone', async ({ page }) => {
    await mockFinanceApi(page, { dashboard })
    await page.goto('/finance')
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Payments', exact: true }).click()
    await expect(page).toHaveURL(/\/finance\/payments/)
    await expect(page.getByRole('heading', { level: 1, name: 'Payments' })).toBeVisible()
  })
})

test.describe('Finance overview on a phone — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await pinSchoolDay(page)
  })

  test('shows the counter today from the year summary, and what is still to come in @phone', async ({ page }) => {
    await mockFinanceApi(page, { dashboard })
    await page.goto('/finance')
    await expect(page.getByRole('heading', { level: 1, name: 'Finance' })).toBeVisible()
    const drawer = page.getByRole('region', { name: 'At the counter today' })
    await expect(drawer).toContainText('NPR 42,000')
    await expect(drawer).toContainText('In 9 payments')
    await expect(page.getByRole('region', { name: /still to come in$/ })).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
  })
})
