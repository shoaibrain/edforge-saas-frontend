// Payments at double text size, from a saved ?month=all link (every payment,
// whatever its day): the smallest phone keeps each name and figure whole, and
// a tablet draws no figure over its neighbour.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, paymentShapes } from '../../fixtures/finance'

async function openAll(page: Page) {
  await (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 32 } })
  const s = paymentShapes()
  await mockFinanceApi(page, { payments: [s.plain, s.mixed, s.family, s.previousOnly, s.voided] })
  await page.goto('/finance/payments?month=all')
  await expect(page.getByText('Every payment, the latest first.')).toBeVisible()
}

/** Words in the page cut by their own box, or past the side of the screen. */
const cut = (page: Page, within: string) =>
  page.evaluate((selector) => {
    const width = document.documentElement.clientWidth
    return [...document.querySelectorAll<HTMLElement>(`${selector}, ${selector} *`)]
      .filter((el) => el.checkVisibility() && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()))
      .filter((el) => {
        const box = el.getBoundingClientRect()
        const clips = getComputedStyle(el).overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1
        return box.width > 1 && (clips || box.right > width + 1 || box.left < -1)
      })
      .map((el) => el.textContent?.trim())
  }, within)

test.describe('Payments at double text size, 320 wide', () => {
  test.use({ role: 'Accountant', viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true })

  test('the title, the day, the names and the figures are whole', async ({ page }) => {
    await openAll(page)
    await expect(page.getByRole('link', { name: /Aarav Sharma/ }).first()).toBeVisible()
    expect(await cut(page, 'main h1, main header p, main li')).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  })
})

test.describe('Payments at double text size, tablet', () => {
  test.use({ role: 'Accountant', viewport: { width: 820, height: 1180 } })

  test('nothing is drawn over its neighbour, and another preset leaves the link behind', async ({ page }) => {
    await openAll(page)
    const row = page.locator('tbody tr').filter({ hasText: 'Aarav Sharma' }).first()
    await expect(row).toBeVisible()
    expect(await row.locator('td').evaluateAll((cells) => cells.filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent))).toEqual([])
    await page.getByRole('button', { name: /^Today, everyone/ }).click()
    await expect(page).toHaveURL(/show=today/)
    await expect(page).not.toHaveURL(/month=/)
  })
})
