// Finance overview (F-3, review screen finance-overview-home). Pins:
//   - who to chase and what is in the drawer: the families to call, the
//     counter today, how late the money still to come in is (the owed model,
//     owedSummary of the year's summary), and what was received today
//   - the month by month charts are Reports', never drawn here
//   - a malformed owed summary leaves owed out, never a 0, and never crashes

import { test, expect } from '../../fixtures/test'
import { SCHOOL_DAY, dashboardSummary, mockFinanceApi, pinSchoolDay } from '../../fixtures/finance'

test.describe('Finance overview', () => {
  test.use({ role: 'TenantAdmin' })

  test.beforeEach(async ({ page }) => {
    // Dev-mode MF remotes compile on first hit — allow for the cold start.
    test.setTimeout(60_000)
    // Today is read against the school's today, inside the year.
    await pinSchoolDay(page)
  })

  test('says who to chase, what is at the counter today and what is still to come in, with no charts', async ({ page }) => {
    await mockFinanceApi(page, {
      dashboard: dashboardSummary({ cashToday: { date: SCHOOL_DAY, total: 5000, paymentCount: 2, byMethod: { cash: 5000 }, lastPaymentAt: null } }),
    })
    await page.goto('/finance')
    await expect(page.getByRole('heading', { level: 1, name: 'Finance' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Families to call first' })).toBeVisible()
    const counter = page.getByRole('region', { name: 'At the counter today' })
    await expect(counter).toContainText('NPR 5,000')
    await expect(counter).toContainText('In 2 payments')
    // Owed NPR 1.8 lakh = not due 90,000 + late 45,000 + 45,000.
    await expect(page.getByRole('region', { name: /^NPR 1,80,000 still to come in$/ })).toBeVisible()
    await expect(page.getByRole('figure')).toHaveCount(0)
    await expect(page.getByText(/Something went wrong|This page didn't open/)).toHaveCount(0)
  })

  test('a malformed owed summary leaves owed out and the page still opens', async ({ page }) => {
    await mockFinanceApi(page, { dashboard: dashboardSummary({ agingReport: { Current: 90000 }, outstanding: '180000' }) })
    await page.goto('/finance')
    await expect(page.getByRole('heading', { level: 1, name: 'Finance' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Usual jobs' })).toBeVisible()
    await expect(page.getByRole('region', { name: /still to come in$/ })).toHaveCount(0)
    await expect(page.getByText(/Something went wrong|This page didn't open/)).toHaveCount(0)
  })
})
