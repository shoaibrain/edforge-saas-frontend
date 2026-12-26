// Wave M2 (#717 spec §5.2): a cashier records a payment on a phone in one
// screen and hands the receipt over at /finance/counter. Runs in the phone-portrait and
// phone-landscape projects (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi } from '../../fixtures/finance'
import { expectFieldFontSize, expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

const URL = '/finance/counter?studentId=stu-aarav'
const invoices = [
  invoice({ id: 'inv-m2-1', invoiceNumber: 'INV-2082-0201', amountDue: 4000, grandTotal: 4000, dueDate: '2026-08-01' }),
  invoice({ id: 'inv-m2-2', invoiceNumber: 'INV-2082-0202', amountDue: 3500, grandTotal: 3500, dueDate: '2099-12-01' }),
]

test.describe('The counter on a phone', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    // Dev-mode MF remotes compile on first hit — allow for the cold start.
    test.setTimeout(60_000)
  })

  test('takes a payment in one screen and offers the receipt to share @phone', async ({ page }) => {
    const captured = await mockFinanceApi(page, { invoices })
    await page.goto(URL)

    await page.getByLabel('Amount received').fill('4000')
    await page.getByRole('button', { name: 'Take NPR 4,000' }).click()

    await expect(page.getByText(/Receipt RCT-2082-0042/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Share' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Next payment' })).toBeVisible()

    const write = captured.writes.find((w) => w.url.includes('/payments/manual'))
    expect(write?.body).toMatchObject({ amount: 4000, gateway: 'cash' })
    expect((write?.body as Record<string, unknown>).idempotencyKey).toBeTruthy()
  })

  test('meets the phone rules: no table, no sideways scroll, 16px fields, 44px Take button @phone', async ({ page }) => {
    await mockFinanceApi(page, { invoices })
    await page.goto(URL)
    await expect(page.getByLabel('Amount received')).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectFieldFontSize(page)
    await expectTapTargets(page.getByRole('button', { name: /^Take NPR/ }))
  })

  test('at 320 wide with 32px text the student and Change stay readable and apart @phone', async ({ page }) => {
    await mockFinanceApi(page, { invoices })
    await page.setViewportSize({ width: 320, height: 700 })
    await page.goto(URL)
    await expect(page.getByLabel('Amount received')).toBeVisible()
    await page.addStyleTag({ content: 'html{font-size:32px}' })

    const change = page.getByRole('button', { name: 'Change' })
    const name = change.locator('xpath=preceding-sibling::div[1]/b')
    const contact = change.locator('xpath=preceding-sibling::div[1]/span')
    expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    const button = await change.boundingBox()
    const text = await contact.boundingBox()
    const apart = button!.y >= text!.y + text!.height || button!.x >= text!.x + text!.width
    expect(apart).toBe(true)
    expect(await contact.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await page.screenshot({ path: '/tmp/shots/new-320.png', fullPage: true })
  })
})
