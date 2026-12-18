// Student account page. Pins:
//   - a Student Accounts row opens its quick look, whose Open the statement opens
//     the student's account page (Wave 2 G6)
//   - the page shows what is owed (open invoices, linked) and the ledger for
//     the period, with a payment linked to its receipt
//   - in a browser far from the school, the ledger window ends on the school's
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

  test('a row opens the account, which shows what is owed and the ledger @smoke', async ({ page }) => {
    await page.goto('/finance/accounts')
    await page.getByRole('row', { name: /Aarav Sharma/ }).click()
    await page.getByRole('button', { name: 'Open the statement' }).click()

    await expect(page).toHaveURL(/\/finance\/accounts\/stu-aarav/)
    await expect(page.getByRole('heading', { level: 1, name: 'Aarav Sharma' })).toBeVisible()

    const owed = page.getByRole('region', { name: "What's owed" })
    await expect(owed.getByRole('link', { name: 'INV-2082-0001' })).toHaveAttribute('href', /\/finance\/invoices\/inv-1$/)

    await expect(page.getByText('Payment received')).toBeVisible()
    await expect(page.getByRole('link', { name: /View receipt/ })).toHaveAttribute(
      'href',
      /\/finance\/payments\/pay-1\/receipt$/,
    )
  })

  test('the statement bar downloads the period chosen @smoke', async ({ page }) => {
    await page.goto('/finance/accounts/stu-aarav')
    await expect(page.getByRole('heading', { level: 1, name: 'Aarav Sharma' })).toBeVisible()

    await page.getByRole('button', { name: 'Statement', exact: true }).click()
    const bar = page.getByRole('dialog', { name: 'Statement PDF' })
    await expect(bar).toBeVisible()
    // The ledger opens on this year (G7); the bar starts on the ledger's period.
    await expect(bar.getByRole('radio', { name: 'Last month' })).toHaveAttribute('aria-checked', 'false')

    await bar.getByRole('radio', { name: 'Last month' }).click()
    const request = page.waitForRequest((req) => new URL(req.url()).pathname.endsWith('/statement/pdf'))
    await bar.getByRole('button', { name: 'Download' }).click()
    const url = new URL((await request).url())

    const from = url.searchParams.get('from') ?? ''
    const to = url.searchParams.get('to') ?? ''
    expect(from < to).toBe(true)
    expect(to < SCHOOL_DAY).toBe(true)
    await expect(bar).toBeHidden()
  })

  test('the ledger shows the statement breakdown from the server (FIN-8.13)', async ({ page }) => {
    await page.route('**/api/finance/schools/*/student-accounts/*/statement?**', (route: Route) =>
      route.fulfill(
        json({
          ...STATEMENT,
          grossCharges: 5500,
          adjustments: -500,
          writeOffs: 0,
          grossReceipts: 2000,
          creditAdjustments: 0,
          voids: -500,
          refunds: 0,
        }),
      ),
    )
    await page.goto('/finance/accounts/stu-aarav')
    const breakdown = page.getByTestId('ledger-breakdown')
    await expect(breakdown).toBeVisible()
    await expect(breakdown).toContainText('Gross charges')
    await expect(breakdown).toContainText('Gross receipts')
    await expect(breakdown).toContainText('Voids')
    await expect(page.getByTestId('ledger-credit-adjustments')).toHaveCount(0)
  })

  test('an older statement without the breakdown keeps the summed figures', async ({ page }) => {
    await page.goto('/finance/accounts/stu-aarav')
    await expect(page.getByText('Payment received')).toBeVisible()
    await expect(page.getByTestId('ledger-breakdown')).toHaveCount(0)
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
