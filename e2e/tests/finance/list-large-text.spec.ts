// The money lists at double text size: the name stays whole on a phone, and on
// a tablet no figure is drawn over its neighbour.

import { test, expect } from '../../fixtures/test'
import type { Locator, Page } from '@playwright/test'
import { mockFinanceApi, paymentShapes } from '../../fixtures/finance'

const doubleText = async (page: Page) =>
  (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 32 } })

const cut = (el: Locator) => el.evaluate((n) => n.scrollWidth > n.clientWidth + 1)

test.describe('Money lists at double text size, phone', () => {
  test.use({ role: 'Accountant', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  for (const list of ['accounts?view=bills&preset=all', 'payments?month=all']) {
    test(`${list}: the name is whole`, async ({ page }) => {
      await doubleText(page)
      const s = paymentShapes()
      await mockFinanceApi(page, { payments: [s.plain, s.mixed, s.family, s.previousOnly] })
      await page.goto(`/finance/${list}`)
      const name = page.locator('li').getByText('Aarav Sharma', { exact: true }).first()
      await expect(name).toBeVisible()
      expect(await cut(name)).toBe(false)
    })
  }
})

test.describe('Money tables at double text size, tablet', () => {
  test.use({ role: 'Accountant', viewport: { width: 820, height: 1180 } })

  for (const list of ['accounts?view=bills&preset=all', 'payments?month=all']) {
    test(`${list}: nothing is drawn over its neighbour`, async ({ page }) => {
      await doubleText(page)
      const s = paymentShapes()
      await mockFinanceApi(page, { payments: [s.plain, s.mixed, s.family, s.previousOnly] })
      await page.goto(`/finance/${list}`)
      const row = page.locator('tbody tr').filter({ hasText: 'Aarav Sharma' }).first()
      await expect(row).toBeVisible()
      expect(await row.locator('td').evaluateAll((cells) => cells.slice(1).filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => `${c.textContent} ${c.scrollWidth}/${c.clientWidth}`))).toEqual([])
    })
  }
})
