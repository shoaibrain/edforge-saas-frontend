import { test, expect } from '../../fixtures/test'
import { invoice } from '../../fixtures/finance'

const line = (description: string, total: number) => ({ id: description, description, quantity: 1, amount: total, discount: 0, taxAmount: 0, total, categoryName: description })
const bill = invoice({
  id: 'i-oct',
  invoiceNumber: 'INV-2027-0002',
  billingPeriod: 'October',
  status: 'overdue',
  dueDate: '2026-10-10',
  grandTotal: 14000,
  amountPaid: 0,
  amountDue: 14000,
  lineItems: [line('Tuition and residence for the month', 12500), line('Transport', 1500)],
} as never)

test.use({ role: 'Parent', viewport: { width: 320, height: 700 }, hasTouch: true })

test('a parent on a small phone can read each bill and its totals', async ({ page }) => {
  await page.route('**/academics/students?*', (route) =>
    route.fulfill({ json: { items: [{ studentId: 'stu-aarav', firstName: 'Ava', lastName: 'Hernandez', email: '', schoolId: 's' }] } }),
  )
  await page.route('**/finance/schools/*/invoices?*', (route) => route.fulfill({ json: { items: [bill], hasMore: false } }))
  await page.goto('/parent-portal/fees')

  const number = page.getByText('INV-2027-0002')
  await expect(number).toBeVisible()
  expect(await number.evaluate((el) => el.closest('p')!.scrollWidth - el.closest('p')!.clientWidth)).toBeLessThanOrEqual(1)

  await number.click()
  const table = page.locator('table')
  await expect(table).toBeVisible()
  for (const cell of await table.locator('tbody td:last-child, thead th:last-child').all()) {
    const box = (await cell.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(320)
  }
})

// Settings > larger text, on the narrowest phone.
const twiceTheText = 'html { font-size: 200% !important }'

test('at 200% text a failed payment keeps its words and button on screen', async ({ page }) => {
  await page.route('**/finance/payments/**verify**', (route) => route.fulfill({ json: { status: 'failed' } }))
  await page.goto('/payments/callback?sessionId=s-failed&status=failed')
  await page.addStyleTag({ content: twiceTheText })

  const back = page.getByRole('button', { name: /Invoices/ })
  await expect(back).toBeVisible()
  for (const part of [back, page.getByText('Payment Failed', { exact: false }).first()]) {
    const box = (await part.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
  }
  await page.screenshot({ path: '/tmp/large-text/failed.png' })
})

test('at 200% text the issued and due dates of a bill do not print over each other', async ({ page }) => {
  await page.route('**/academics/students?*', (route) =>
    route.fulfill({ json: { items: [{ studentId: 'stu-aarav', firstName: 'Ava', lastName: 'Hernandez', email: '', schoolId: 's' }] } }),
  )
  await page.route('**/finance/schools/*/invoices?*', (route) => route.fulfill({ json: { items: [bill], hasMore: false } }))
  await page.goto('/parent-portal/fees')
  await page.getByText('INV-2027-0002').click()
  await expect(page.locator('table')).toBeVisible()
  await page.addStyleTag({ content: twiceTheText })

  const due = page.getByText('Due Date').locator('xpath=..')
  const issued = page.getByText('Issue', { exact: false }).first().locator('xpath=..')
  const [a, b] = [(await issued.boundingBox())!, (await due.boundingBox())!]
  expect(a.x + a.width <= b.x || a.y + a.height <= b.y).toBe(true)
  const name = (await page.getByText('EdForge E2E Secondary School').first().boundingBox())!
  expect(name.x + name.width).toBeLessThanOrEqual(320)
  for (const el of [issued, due]) expect(await el.evaluate((n) => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: '/tmp/large-text/invoice.png' })
})

test('with a keyboard, the bill row shows focus and takes it back after Back', async ({ page, browserName }) => {
  // Safari's Tab passes over links and buttons unless Option is held.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.route('**/academics/students?*', (route) =>
    route.fulfill({ json: { items: [{ studentId: 'stu-aarav', firstName: 'Ava', lastName: 'Hernandez', email: '', schoolId: 's' }] } }),
  )
  await page.route('**/finance/schools/*/invoices?*', (route) => route.fulfill({ json: { items: [bill], hasMore: false } }))
  await page.goto('/parent-portal/fees')
  const row = page.getByRole('button', { name: /INV-2027-0002/ })
  await expect(row).toBeVisible()
  for (let i = 0; i < 40 && !(await row.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press(tab)
  await expect(row).toBeFocused()
  // The card clips what is drawn outside the row, so the ring has to sit inside it.
  expect(await row.evaluate((el) => parseFloat(getComputedStyle(el).outlineOffset))).toBeLessThan(0)
  await page.screenshot({ path: '/tmp/large-text/row.png' })

  await page.keyboard.press('Enter')
  await expect(page.locator('table')).toBeVisible()
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false)
  await page.keyboard.press(tab)
  await page.keyboard.press('Enter')
  await expect(row).toBeFocused()
})
