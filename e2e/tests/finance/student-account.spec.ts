// Student account page (review screen "A student's account"). Pins:
//   - a Student Accounts row opens its quick look, whose Open account opens
//     the student's account page (Wave 2 G6)
//   - the page shows the statement (Charged / Paid or credited / Balance) and
//     the open bills; Share statement sends the year on the page
//   - in a browser far from the school, the statement ends on the school's
//     date (FIN-3.1); the e2e workspace is Asia/Kathmandu
// The ledger window is read against the school's today and stops at the
// year's end, so the clock is pinned inside the e2e year (SCHOOL_DAY).

import type { Route } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi, pinSchoolDay, SCHOOL_DAY, SCHOOL_ID } from '../../fixtures/finance'

const ACCOUNT = {
  id: 'acct-aarav',
  studentId: 'stu-aarav',
  schoolId: SCHOOL_ID,
  studentName: 'Aarav Sharma',
  studentFullName: 'Aarav Sharma',
  gradeLevel: '5',
  balance: 5000,
  totalPaid: 1500,
  lastPaymentDate: '2026-06-01',
  createdAt: '2026-05-01T00:00:00.000Z',
  updatedAt: '2026-06-01T00:00:00.000Z',
}

const STATEMENT = {
  accountId: ACCOUNT.id,
  studentId: ACCOUNT.studentId,
  schoolId: SCHOOL_ID,
  studentName: ACCOUNT.studentName,
  currency: 'NPR',
  periodFrom: '2026-06-01',
  periodTo: '2026-06-30',
  previousBalance: 1500,
  lines: [
    { entryId: 'e1', date: '2026-06-01', entryType: 'invoice', referenceId: 'inv-1', description: 'Invoice INV-2082-0001 issued', debit: 5000, credit: 0, balance: 6500, createdAt: '2026-06-01T04:00:00.000Z' },
    { entryId: 'e2', date: '2026-06-02', entryType: 'payment', referenceId: 'pay-1', description: 'Payment RCP-2082-0001 via cash → invoice INV-2082-0001', debit: 0, credit: 1500, balance: 5000, createdAt: '2026-06-02T04:00:00.000Z' },
  ],
  periodCharges: 5000,
  periodPayments: 1500,
  closingBalance: 5000,
  truncated: false,
  generatedAt: '2026-06-02T05:00:00.000Z',
}

const SUMMARY = { totalAccounts: 1, accountsWithBalance: 1, accountsFullyPaid: 0, totalOutstanding: 5000, totalPaid: 1500, truncated: false }

function json(body: unknown) {
  return { status: 200, contentType: 'application/json', body: JSON.stringify(body) }
}

test.describe('Student account page (Accountant)', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(async ({ page }) => {
    // Dev-mode MF remotes compile on first hit — allow for the cold start.
    test.setTimeout(60_000)
    await pinSchoolDay(page)
    await mockFinanceApi(page, { invoices: [invoice()] })
    await page.route('**/api/finance/schools/*/student-accounts**', (route: Route) => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith('/summary')) return route.fulfill(json(SUMMARY))
      if (path.endsWith('/statement/pdf')) {
        return route.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' })
      }
      if (path.endsWith('/statement')) return route.fulfill(json(STATEMENT))
      return route.fulfill(json({ items: [ACCOUNT], hasMore: false }))
    })
  })

  test('a row opens the account: the statement to the balance and the open bills @smoke', async ({ page }) => {
    await page.goto('/finance/accounts')
    await page.getByRole('row', { name: /Aarav Sharma/ }).click()
    await page.getByRole('button', { name: 'Open account' }).click()

    await expect(page).toHaveURL(/\/finance\/accounts\/stu-aarav/)
    await expect(page.getByRole('heading', { level: 1, name: 'Aarav Sharma' })).toBeVisible()

    const bills = page.getByRole('region', { name: 'Open bills' })
    await expect(bills).toBeVisible()

    const statement = page.getByRole('table')
    await expect(statement.getByRole('columnheader', { name: 'Paid or credited' })).toBeVisible()
    await expect(statement.getByRole('row').last()).toContainText('Payment RCP-2082-0001')
    // No "family family", no uppercase stat strip, no ledger tabs.
    await expect(page.getByText(/family family/)).toHaveCount(0)
    await expect(page.getByRole('tab', { name: 'Ledger' })).toHaveCount(0)
  })

  test('Share statement sends the year on the page as a PDF @smoke', async ({ page }) => {
    await page.goto('/finance/accounts/stu-aarav')
    await expect(page.getByRole('heading', { level: 1, name: 'Aarav Sharma' })).toBeVisible()

    const request = page.waitForRequest((req) => new URL(req.url()).pathname.endsWith('/statement/pdf'))
    await page.getByRole('button', { name: 'Share statement' }).click()
    const url = new URL((await request).url())
    expect(url.searchParams.get('from')).toBe('2025-04-14')
    expect(url.searchParams.get('to')).toBe(SCHOOL_DAY)
  })

  test('the accountant is never told only the principal can credit; the credit note waits on the API', async ({ page }) => {
    await page.goto('/finance/accounts/stu-aarav')
    await expect(page.getByRole('heading', { level: 1, name: 'Aarav Sharma' })).toBeVisible()
    await expect(page.getByText(/Only the school.s Principal/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Credit note' })).toHaveCount(0)
  })

  test.describe('in a Chicago browser', () => {
    test.use({ timezoneId: 'America/Chicago' })

    test("the ledger window ends on the school's date, not the browser's @smoke", async ({ page }) => {
      // 19:00 UTC: still 15 Jan in Chicago, already 16 Jan in Kathmandu (inside the year).
      await page.clock.setFixedTime(new Date('2026-01-15T19:00:00Z'))
      const statementRequest = page.waitForRequest((req) => new URL(req.url()).pathname.endsWith('/statement'))
      await page.goto('/finance/accounts/stu-aarav')
      const to = new URL((await statementRequest).url()).searchParams.get('to')
      expect(to).toBe('2026-01-16')
    })
  })
})
