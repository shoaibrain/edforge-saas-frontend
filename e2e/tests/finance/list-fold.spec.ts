// S8 (P-2 list board): on a tablet (820 × 1180) and a desktop (1280 × 800)
// the first data row of Payments and Invoices sits above the fold, and the
// first control of Take a payment and Bill students does too (S8-12).

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, paymentShapes, pinSchoolDay } from '../../fixtures/finance'

const SIZES = [
  { name: 'tablet 820', width: 820, height: 1180 },
  { name: 'desktop 1280', width: 1280, height: 800 },
]

async function bottomOf(page: Page, locator: ReturnType<Page['locator']>) {
  await expect(locator).toBeVisible()
  const box = await locator.boundingBox()
  expect(box).not.toBeNull()
  return box!.y + box!.height
}

for (const size of SIZES) {
  test.describe(`Above the fold at ${size.name}`, () => {
    test.use({ role: 'Accountant', viewport: { width: size.width, height: size.height } })

    test.beforeEach(() => {
      test.setTimeout(60_000)
    })

    test('Payments: the first payment row', async ({ page }) => {
      const s = paymentShapes()
      await mockFinanceApi(page, { payments: [s.plain, s.mixed, s.family, s.previousOnly] })
      await page.goto('/finance/payments?month=all')
      const first = page.locator('tbody tr').filter({ hasText: /RCT-/ }).first()
      expect(await bottomOf(page, first)).toBeLessThanOrEqual(size.height)
    })

    test('Invoices: the first invoice row', async ({ page }) => {
      await mockFinanceApi(page)
      await page.goto('/finance/invoices')
      const first = page.locator('tbody tr').filter({ hasText: /INV-/ }).first()
      expect(await bottomOf(page, first)).toBeLessThanOrEqual(size.height)
    })

    test('Take a payment: the page title, then the find field', async ({ page }) => {
      await mockFinanceApi(page)
      await page.goto('/finance/payments/record')
      await expect(page.getByRole('heading', { level: 1, name: 'Take a payment' })).toBeVisible()
      const find = page.getByRole('combobox').or(page.getByRole('textbox')).first()
      expect(await bottomOf(page, find)).toBeLessThanOrEqual(size.height)
    })

    test('Bill students: the page title, then the who field', async ({ page }) => {
      await pinSchoolDay(page)
      await mockFinanceApi(page)
      await page.goto('/finance/invoices/generate')
      await expect(page.getByRole('heading', { level: 1, name: 'Bill students' })).toBeVisible()
      const who = page.getByRole('combobox').or(page.getByRole('textbox')).first()
      expect(await bottomOf(page, who)).toBeLessThanOrEqual(size.height)
    })
  })
}
