/**
 * The shared segment bar and the phone dock on small phones, at the normal text size and at twice it: no label
 * runs out of its button and no button covers the next. The app's type is set in px, so the test doubles it on
 * the page.
 */
import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

const doubleText = (page: Page) =>
  page.evaluate(() => {
    const sizes = [...document.querySelectorAll<HTMLElement>('body *')].map((el) => {
      const { fontSize, lineHeight } = getComputedStyle(el)
      return [el, parseFloat(fontSize) * 2, parseFloat(lineHeight) * 2] as const
    })
    for (const [el, font, line] of sizes) {
      el.style.setProperty('font-size', `${font}px`, 'important')
      if (line) el.style.setProperty('line-height', `${line}px`, 'important')
    }
  })

/** What is wrong with a row of buttons: words past their own button's sides, or one button over another. */
const clashes = (page: Page, buttons: string) =>
  page.locator(buttons).evaluateAll((els) => {
    const items = els.map((el) => {
      const words = document.createRange()
      words.selectNodeContents(el)
      const box = el.getBoundingClientRect()
      const folded = el.querySelector<HTMLElement>('[data-dock-name]')?.offsetWidth === 1 // for screen readers only
      return { name: el.textContent || el.getAttribute('aria-label'), box, words: folded ? box : words.getBoundingClientRect() }
    })
    return items.flatMap(({ name, box, words }, i) => [
      ...(words.left < box.left - 1 || words.right > box.right + 1 ? [`${name} runs out of its button`] : []),
      ...(box.right > innerWidth ? [`${name} is off the screen`] : []),
      ...items
        .slice(i + 1)
        .filter((o) => box.left < o.box.right - 1 && o.box.left < box.right - 1 && box.top < o.box.bottom - 1 && o.box.top < box.bottom - 1)
        .map((o) => `${name} is over ${o.name}`),
    ])
  })

const DOCK = '[data-dock] :is([data-dock-tab], .ef-dock-circ)'

test.use({ isMobile: true, hasTouch: true })

test.describe('at 320 px', () => {
  test.use({ viewport: { width: 320, height: 568 } })

  test('a segment with no room for its words moves to a new line @phone', async ({ page }) => {
    await page.goto('/calendar')
    const segments = page.locator('.ef-seg > button')
    await expect(segments).toHaveCount(4)
    const tops = () => segments.evaluateAll((els) => new Set(els.map((el) => el.getBoundingClientRect().top)).size)
    expect(await tops()).toBe(1)
    await doubleText(page)
    await expect.poll(() => clashes(page, '.ef-seg > button')).toEqual([])
    expect(await tops()).toBeGreaterThan(1)
  })

  test('no place in the dock sits under the search circle @phone', async ({ page }) => {
    await page.goto('/home')
    await expect(page.locator('[data-dock-tab]').first()).toBeVisible()
    await expect.poll(() => clashes(page, DOCK)).toEqual([])
  })
})

test.describe('at 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('the dock folds its words when the text grows @phone', async ({ page }) => {
    await page.goto('/home')
    const dock = page.locator('[data-dock]')
    await expect(page.locator('[data-dock-tab]').first()).toBeVisible()
    await expect(dock).not.toHaveClass(/dk-fold/)
    await doubleText(page)
    await expect(dock).toHaveClass(/dk-fold/)
    expect(await clashes(page, DOCK)).toEqual([])
  })
})
