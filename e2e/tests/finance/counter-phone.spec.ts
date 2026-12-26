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

  test('at 200% text on a narrow phone the name stays whole and the amount sits clear of the bill @phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 })
    await mockFinanceApi(page, { invoices: [invoice({ id: 'inv-big', invoiceNumber: 'INV-2082-0201', amountDue: 82150, grandTotal: 82150, dueDate: '2026-08-01' })] })
    await page.goto(URL)
    await expect(page.getByLabel('Amount received')).toBeVisible()
    await page.addStyleTag({ content: 'html { font-size: 200% !important }' })

    const name = page.getByTestId('counter-payer')
    expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.clientWidth > 100)).toBe(true)

    const row = page.locator('[data-task-line]').filter({ hasText: 'INV-2082-0201' })
    const bill = (await row.getByText(/INV-2082-0201/).boundingBox())!
    const amount = (await row.getByText('NPR 82,150', { exact: true }).boundingBox())!
    // The title's last line ends above the bill's line, and line height grows with the text.
    const lines = await row.getByText(/INV-2082-0201/).evaluate((el) => {
      const range = document.createRange()
      range.selectNodeContents(el.parentElement!.firstChild!)
      const style = getComputedStyle(el)
      return { titleBottom: range.getBoundingClientRect().bottom, billTop: el.getBoundingClientRect().top, roomy: parseFloat(style.lineHeight) >= parseFloat(style.fontSize) }
    })
    expect(lines.roomy).toBe(true)
    expect(lines.billTop).toBeGreaterThanOrEqual(lines.titleBottom - 2)
    const apart = amount.y >= bill.y + bill.height - 1 || amount.x >= bill.x + bill.width - 1
    expect(apart).toBe(true)
    expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    // The money on the Take button stays inside it.
    expect(await page.getByRole('button', { name: /^Take NPR/ }).evaluate((el) => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    await page.setViewportSize({ width: 320, height: 1400 })
    await page.screenshot({ path: test.info().outputPath('large-text.png') })
  })
})
