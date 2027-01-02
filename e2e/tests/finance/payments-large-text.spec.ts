// Payments at double text size, from a saved ?month=all link (every payment,
// whatever its day): the smallest phone keeps each name and figure whole, and
// a tablet draws no figure over its neighbour. The sample school's dollars have
// no space to wrap at ("$5,100"), so they show a cut figure that "NPR 5,000" hides.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, paymentShapes } from '../../fixtures/finance'
import { mockSampleSchool } from '../../fixtures/sample-school'
import { reviewScenario } from '../../fixtures/review-school'
import { serveHandlers } from '../../fixtures/msw-route'

const doubleText = async (page: Page) =>
  (await page.context().newCDPSession(page)).send('Page.setFontSizes', { fontSizes: { standard: 32 } })

async function openAll(page: Page) {
  await doubleText(page)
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

/** Faults in the phone rows: a figure cut or past its row, a word split over two lines though the row has room for it. */
const rowFaults = (page: Page, list = 'main li[data-row-id]') =>
  page.locator(list).evaluateAll((rows) =>
    rows.flatMap((row) => {
      const link = row.querySelector('a')!
      const pad = getComputedStyle(link)
      const side = link.getBoundingClientRect()
      const left = side.left + parseFloat(pad.paddingLeft) - 1
      const right = side.right - parseFloat(pad.paddingRight) + 1
      const faults: string[] = []
      const texts = document.createTreeWalker(link, NodeFilter.SHOW_TEXT)
      while (texts.nextNode()) {
        const node = texts.currentNode as Text
        const el = node.parentElement!
        if (el.closest('[aria-hidden="true"]') || !el.checkVisibility()) continue
        for (let box: HTMLElement | null = el; box && box !== link; box = box.parentElement)
          if (getComputedStyle(box).overflowX !== 'visible' && box.scrollWidth > box.clientWidth) faults.push(`cut: ${node.data}`)
        for (const word of node.data.matchAll(/\S+/g)) {
          const range = document.createRange()
          range.setStart(node, word.index)
          range.setEnd(node, word.index + word[0].length)
          const parts = [...range.getClientRects()]
          if (parts.some((r) => r.left < left || r.right > right)) faults.push(`past the row: ${word[0]}`)
          const wide = parts.reduce((n, r) => n + r.width, 0)
          if (new Set(parts.map((r) => Math.round(r.top))).size > 1 && wide <= right - left) faults.push(`split: ${word[0]}`)
        }
      }
      return faults
    }),
  )

for (const { who, role, persona, show } of [
  { who: 'admin, Refunds and voids', role: 'TenantAdmin', persona: 'admin', show: '' },
  { who: 'admin, Today', role: 'TenantAdmin', persona: 'admin', show: '?show=today' },
  { who: 'accountant, Today mine', role: 'Accountant', persona: 'accountant', show: '' },
] as const)
  test.describe(`Payments in dollars, 320 wide: ${who}`, () => {
    test.use({ role, viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true })

    const open = async (page: Page) => {
      await mockSampleSchool(page, { persona })
      await page.goto(`/finance/payments${show}`)
      await expect(page.locator('main li[data-row-id]').filter({ hasText: /\$\d/ }).first()).toBeVisible({ timeout: 30_000 })
    }

    test('at double text size every figure and name is whole', async ({ page }) => {
      await doubleText(page)
      await open(page)
      expect(await rowFaults(page)).toEqual([])
    })

    test('at the usual text size the face, the name and the figure share a line', async ({ page }) => {
      await open(page)
      expect(await rowFaults(page)).toEqual([])
      const beside = await page.locator('main li[data-row-id] a').evaluateAll((links) =>
        links.map((link) => {
          const [face, words] = [...link.children].map((el) => el.getBoundingClientRect())
          const [name, figure] = [...link.children[1].children].map((el) => el.getBoundingClientRect())
          return words.left >= face.right && figure.left >= name.right
        }),
      )
      expect(beside).not.toContain(false)
    })
  })

test.describe('Payments before the first payment, 320 wide', () => {
  test.use({ role: 'TenantAdmin', viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true })

  test('at double text size the families expected today and their amounts are whole', async ({ page }) => {
    await doubleText(page)
    await mockSampleSchool(page, { persona: 'admin' })
    await serveHandlers(page, reviewScenario('finance-payments-payments:empty')!)
    await page.goto('/finance/payments')
    const expected = 'main section[aria-label="Expected today"] li'
    await expect(page.locator(expected).filter({ hasText: '$5,100' })).toBeVisible({ timeout: 30_000 })
    expect(await rowFaults(page, expected)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
    expect(await cut(page, expected)).toEqual([])
  })
})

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
    await page.getByRole('button', { name: /^Refunds and voids/ }).click()
    await expect(page).toHaveURL(/show=reversed/)
    await expect(page).not.toHaveURL(/month=/)
  })
})
