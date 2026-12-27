// On a 360px phone, words keep their room instead of running one to a line or being cut.
import { test, expect } from '../../fixtures/test'
import { invoice } from '../../fixtures/finance'

test.use({ role: 'Accountant', viewport: { width: 360, height: 780 }, hasTouch: true })

const width = async (locator: import('@playwright/test').Locator) => (await locator.boundingBox())!.width

test.describe('for the school admin', () => {
  // Only the principal and school admin open student reports.
  test.use({ role: 'TenantAdmin' })

  test('the student reports header keeps its line above the year', async ({ page }) => {
    // The guardian contacts report reads the school's families for their contact marks.
    await page.route('**/api/academics/schools/*/families**', (route) => route.fulfill({ json: { items: [], hasMore: false } }))
    await page.goto('/academics/students/reports')
    const title = page.getByRole('heading', { level: 1, name: 'Student reports' })
    await expect(title).toBeVisible()
    expect(await width(title.locator('..'))).toBeGreaterThanOrEqual(240)
  })
})

test('invoice total labels are whole', async ({ page }) => {
  await page.route('**/finance/schools/*/invoices/i-1*', (route) => route.fulfill({ json: invoice({ id: 'i-1', grandTotal: 14000, amountDue: 14000, amountPaid: 0 } as never) }))
  await page.goto('/finance/invoices/i-1')
  for (const word of ['To pay', 'Tuition Fee']) {
    const label = page.getByText(word, { exact: true }).first()
    await expect(label).toBeVisible()
    expect(await label.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  }
})

test('a payment gateway’s description has a line to run along', async ({ page }) => {
  await page.route('**/finance/schools/*/payment-gateways**', (route) =>
    route.fulfill({ json: [{ gateway: 'esewa', isEnabled: true, isTestMode: false, credentials: { merchantCode: '****' } }] }),
  )
  await page.goto('/finance/configuration/payment-gateways')
  const description = page.getByRole('button', { name: /eSewa/ }).locator('p').nth(1)
  await expect(description).toBeVisible()
  expect(await width(description)).toBeGreaterThanOrEqual(150)

  await page.getByRole('button', { name: /eSewa/ }).click()
  await expect(page.getByRole('checkbox', { name: 'Test Mode' })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: /Enable/ })).toBeChecked()
  await expect(page.getByLabel('Merchant Code')).toHaveValue('****')
  await page.screenshot({ path: '/tmp/shots/gw.png', fullPage: false })
})

test('a task’s name is whole beside Cancel', async ({ page }) => {
  for (const [path, name] of [['/finance/credit-notes/new', 'New credit note'], ['/finance/configuration/discount-rules/new', 'New discount rule']] as const) {
    await page.goto(path)
    const title = page.locator('[data-task-bar] h1', { hasText: name })
    await expect(title).toBeVisible()
    expect(await title.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    const cancel = (await page.locator('[data-task-cancel]').boundingBox())!
    expect(cancel.x + cancel.width).toBeLessThanOrEqual((await title.boundingBox())!.x)
  }
})

test('the counter’s name is whole, with the way out at the foot', async ({ page }) => {
  await page.goto('/finance/counter')
  const title = page.locator('[data-task-title-bar] span', { hasText: 'Take a payment' })
  await expect(title).toBeVisible()
  expect(await title.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  await expect(page.locator('[data-task-way-out]')).toBeVisible()
})
