// Accounts by bill on a phone, and the old Invoices addresses that now open it.
// Runs in the phone projects (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi, pinSchoolDay, SCHOOL_DAY } from '../../fixtures/finance'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

// Days from the pinned school day: the list shows the e2e year (2025-04-14 …
// 2026-04-13), so its invoices and "today" both sit inside it.
const dayOffset = (days: number) => new Date(Date.parse(`${SCHOOL_DAY}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const invoices = [
  invoice({ id: 'inv-p1', invoiceNumber: 'INV-2082-0410', studentId: 'stu-aarav', studentName: 'Aarav Sharma', dueDate: dayOffset(-12), issuedDate: dayOffset(-20), status: 'overdue' }),
  invoice({ id: 'inv-p2', invoiceNumber: 'INV-2082-0411', studentId: 'stu-sita', studentName: 'Sita Sharma', dueDate: dayOffset(10), issuedDate: dayOffset(-5), amountPaid: 5000, amountDue: 0, status: 'paid' }),
]

test.describe('Accounts by bill on a phone', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await pinSchoolDay(page)
    await mockFinanceApi(page, { invoices })
  })

  test('an old Invoices address opens the bills as a list @phone', async ({ page }) => {
    await page.goto('/finance/invoices?month=all&chip=all&status=paid')
    await expect(page).toHaveURL(/\/finance\/accounts\?.*view=bills.*preset=paid/)
    await expect(page.getByRole('link', { name: /Sita Sharma/ })).toBeVisible()
    await expectNoTable(page)
  })

  test('an old Late link lists the late bills, and a row pushes the invoice @phone', async ({ page }) => {
    await page.goto('/finance/invoices?late=true')
    await expect(page).toHaveURL(/preset=late/)
    await expect(page.getByRole('link', { name: /Sita Sharma/ })).toHaveCount(0)
    await page.getByRole('link', { name: /Aarav Sharma/ }).click()
    await expect(page).toHaveURL(/\/finance\/invoices\/inv-p1/)
  })

  test('meets the phone rules @phone', async ({ page }) => {
    await page.goto('/finance/accounts?view=bills&preset=all')
    await expect(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Aarav Sharma/ })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('button', { name: 'Filters' }))
  })
})
