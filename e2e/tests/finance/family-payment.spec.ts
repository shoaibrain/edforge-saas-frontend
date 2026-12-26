// Take a payment for brothers and sisters (FB-4.x on the one counter). Pins:
//   - the student→family resolve request CARRIES ?schoolId= (backend 400s
//     without it — the fixture mirrors that, so a missing param fails loudly)
//   - the family header and both children come along; the amount starts empty
//   - one receipt pays both children, with its PDF one tap away
//   - the POST body for two children: { familyId, applications, amount ===
//     sum(applications) }, NO top-level invoiceId, NO currency
//   - a bank transfer can't pay more than is owed, and never POSTs

import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi, SCHOOL_ID } from '../../fixtures/finance'

const familyInvoices = [
  invoice({ id: 'inv-fam-1', invoiceNumber: 'INV-2082-0101', amountDue: 4000, grandTotal: 4000, dueDate: '2026-08-01' }),
  invoice({ id: 'inv-fam-2', invoiceNumber: 'INV-2082-0102', studentId: 'stu-bhavna', studentName: 'Bhavna Poudel', amountDue: 2500, grandTotal: 2500, dueDate: '2026-08-02' }),
]

test.describe('Take a payment — brothers and sisters', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    // Dev-mode MF remotes compile on first hit — allow for the cold start.
    test.setTimeout(60_000)
  })

  test('happy path — the family comes along and one receipt pays both children @smoke', async ({ page }) => {
    const captured = await mockFinanceApi(page, { invoices: familyInvoices })
    const familyRequest = page.waitForRequest((req) => /\/api\/academics\/students\/stu-aarav\/family/.test(req.url()))
    await page.goto('/finance/payments/record?studentId=stu-aarav&studentName=Aarav%20Sharma')

    // REGRESSION: the family resolve MUST carry ?schoolId= (400 without it).
    const req = await familyRequest
    expect(new URL(req.url()).searchParams.get('schoolId')).toBe(SCHOOL_ID)

    await expect(page.getByRole('heading', { name: 'Sharma Family' })).toBeVisible()
    const children = page.getByRole('group', { name: 'Brothers and sisters' })
    await expect(children.getByRole('checkbox')).toHaveCount(2)

    const amount = page.getByLabel('Amount received')
    await expect(amount).toHaveValue('')
    await amount.fill('6500')
    await page.getByRole('button', { name: /^Record NPR/ }).click()

    // One receipt for both children, offered to open or print as a PDF.
    await expect(page.getByText('NPR 6,500 recorded · 1 receipt')).toBeVisible()
    await expect(page.getByText('RCT-2082-0042')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Receipt PDF' })).toBeVisible()
    const write = captured.writes.find((w) => w.url.includes('/payments/manual'))
    expect(write).toBeTruthy()
    const body = write!.body as Record<string, any>
    expect(body.familyId).toBe('fam-sharma-1')
    expect(body.applications).toEqual([
      { invoiceId: 'inv-fam-1', amount: 4000 },
      { invoiceId: 'inv-fam-2', amount: 2500 },
    ])
    expect(body.amount).toBe(6500)
    expect('invoiceId' in body).toBe(false)
    expect('currency' in body).toBe(false)
    expect(body.gateway).toBe('cash')
    expect(body.idempotencyKey).toBeTruthy()
  })

  test('a bank transfer can not pay more than is owed', async ({ page }) => {
    const captured = await mockFinanceApi(page, { invoices: familyInvoices })
    await page.goto('/finance/payments/record?studentId=stu-aarav&studentName=Aarav%20Sharma')
    await expect(page.getByRole('heading', { name: 'Sharma Family' })).toBeVisible()
    await page.getByRole('radio', { name: /Bank/ }).click()
    await page.getByLabel('Amount received').fill('9000')
    await expect(page.getByRole('button', { name: /can't pay more than is owed/ })).toBeVisible()
    expect(captured.writes.filter((w) => w.url.includes('/payments/manual'))).toHaveLength(0)
  })
})

test.describe('An accountant at the counter, from Today', () => {
  test.use({ role: 'Accountant' })

  // The session is seeded: the sign-in form itself is not exercised here.
  test('finds a family, takes a payment and opens the receipt', async ({ page }) => {
    test.setTimeout(60_000)
    const captured = await mockFinanceApi(page, { invoices: familyInvoices })
    await page.goto('/home')
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible()
    await page.getByRole('link', { name: 'Counter', exact: true }).click()

    await page.getByRole('combobox', { name: 'Search a student or a family' }).fill('Aarav')
    await page.getByRole('option', { name: /Aarav Sharma/ }).click()
    await expect(page.getByRole('heading', { name: 'Sharma Family' })).toBeVisible()
    await page.getByLabel('Amount received').fill('6500')
    await page.getByRole('button', { name: /^Record NPR/ }).click()

    await expect(page.getByText('NPR 6,500 recorded · 1 receipt')).toBeVisible()
    expect(captured.writes.filter((w) => w.url.includes('/payments/manual'))).toHaveLength(1)
    await page.getByRole('button', { name: 'Open receipt' }).click()
    await expect(page).toHaveURL(/\/finance\/payments\/pay-new/)
    await expect(page.getByRole('main').getByText('RCT-2082-0042').first()).toBeVisible()
    await expect(page.getByRole('main').getByText('NPR 6,500').first()).toBeVisible()
  })
})
