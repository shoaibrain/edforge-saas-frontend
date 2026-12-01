// #717 A3 (M3): Invoices on a phone: the month's summary, All / Late / Paid,
// days late amber under 60 days, and a row that pushes the student's account.
// Runs in the phone projects (@phone). Remote route — requires served
// remotes. Written for the slice; not yet run in CI.

import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi } from '../../fixtures/finance'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

const dayOffset = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
const invoices = [
  invoice({ id: 'inv-p1', invoiceNumber: 'INV-2082-0410', studentId: 'stu-aarav', studentName: 'Aarav Sharma', dueDate: dayOffset(-12), issuedDate: dayOffset(-20) }),
  invoice({ id: 'inv-p2', invoiceNumber: 'INV-2082-0411', studentId: 'stu-sita', studentName: 'Sita Sharma', dueDate: dayOffset(10), issuedDate: dayOffset(-5), amountPaid: 5000, amountDue: 0, status: 'paid' }),
]

test.describe('Invoices on a phone', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('shows the year as a list with days late in amber, and no repeats row @phone', async ({ page }) => {
    await mockFinanceApi(page, { invoices })
    await page.goto('/finance/invoices?month=all')
    await expect(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeVisible()
    await expect(page.getByText('12 days late')).toBeVisible()
    await expect(page.getByText(/repeat/i)).toHaveCount(0)
    await expectNoTable(page)
  })

  test('Late narrows the list and a row pushes the account @phone', async ({ page }) => {
    await mockFinanceApi(page, { invoices })
    await page.goto('/finance/invoices?month=all')
    await page.getByRole('button', { name: /^Late · / }).click()
    await expect(page).toHaveURL(/late=true/)
    await expect(page.getByRole('link', { name: /Sita Sharma/ })).toHaveCount(0)
    await page.getByRole('link', { name: /Aarav Sharma/ }).click()
    await expect(page).toHaveURL(/\/finance\/accounts\/stu-aarav/)
  })

  test('meets the phone rules @phone', async ({ page }) => {
    await mockFinanceApi(page, { invoices })
    await page.goto('/finance/invoices?month=all')
    await expect(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('button', { name: /^Late · / }))
  })
})
