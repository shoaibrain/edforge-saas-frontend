// #717 A3 (M3): Invoices on a phone: the year's summary, days late amber
// under 60 days, and a row that pushes the student's account. All / Late /
// Paid became the Filters sheet's Status (#756 §6.5): Late is "Overdue", and
// an older ?late=true link opens as that filter. Runs in the phone projects
// (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi, pinSchoolDay, SCHOOL_DAY } from '../../fixtures/finance'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

// Days from the pinned school day: the list shows the e2e year (2025-04-14 …
// 2026-04-13), so its invoices and "today" both sit inside it.
const dayOffset = (days: number) => new Date(Date.parse(`${SCHOOL_DAY}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const invoices = [
  invoice({ id: 'inv-p1', invoiceNumber: 'INV-2082-0410', studentId: 'stu-aarav', studentName: 'Aarav Sharma', dueDate: dayOffset(-12), issuedDate: dayOffset(-20) }),
  invoice({ id: 'inv-p2', invoiceNumber: 'INV-2082-0411', studentId: 'stu-sita', studentName: 'Sita Sharma', dueDate: dayOffset(10), issuedDate: dayOffset(-5), amountPaid: 5000, amountDue: 0, status: 'paid' }),
]

test.describe('Invoices on a phone', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await pinSchoolDay(page)
  })

  test('shows the year as a list with days late in amber, and no repeats row @phone', async ({ page }) => {
    await mockFinanceApi(page, { invoices })
    await page.goto('/finance/invoices?month=all')
    await expect(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeVisible()
    await expect(page.getByText('12 days late')).toBeVisible()
    await expect(page.getByText(/repeat/i)).toHaveCount(0)
    await expectNoTable(page)
  })

  test('Overdue narrows the list and a row pushes the account @phone', async ({ page }) => {
    await mockFinanceApi(page, { invoices })
    await page.goto('/finance/invoices?month=all')
    await expect(page.getByRole('link', { name: /Sita Sharma/ })).toBeVisible()

    await page.getByRole('button', { name: 'Filters' }).click()
    const sheet = page.getByRole('dialog', { name: 'Filters' })
    await sheet.getByRole('group', { name: 'Status' }).getByRole('checkbox', { name: 'Overdue' }).check()
    await sheet.getByRole('button', { name: 'Show 1 result' }).click()

    await expect(page).toHaveURL(/filters=/)
    await expect(page.getByRole('link', { name: /Sita Sharma/ })).toHaveCount(0)
    await page.getByRole('link', { name: /Aarav Sharma/ }).click()
    await expect(page).toHaveURL(/\/finance\/accounts\/stu-aarav/)
  })

  test('an older Late link opens narrowed to the late invoices @phone', async ({ page }) => {
    await mockFinanceApi(page, { invoices })
    await page.goto('/finance/invoices?month=all&late=true')
    await expect(page.getByRole('link', { name: /Aarav Sharma/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Sita Sharma/ })).toHaveCount(0)
  })

  test('meets the phone rules @phone', async ({ page }) => {
    await mockFinanceApi(page, { invoices })
    await page.goto('/finance/invoices?month=all')
    await expect(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('button', { name: 'Filters' }))
  })
})
