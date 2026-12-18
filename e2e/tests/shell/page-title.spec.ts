/**
 * A visible page title on every core route (S7-08, #902; P-4 fold check).
 *
 * Visits each core route at phone 375, tablet 820 and desktop 1280 with a
 * mocked signed-in session and the school served at production scale
 * (e2e/fixtures/scale.ts, as request-budget.spec.ts does), and checks that
 * the page has exactly one visible h1 with words in it. A title kept for
 * screen readers only (`sr-only`) does not count.
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { CORE_ROUTES, SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'


const SIZES = {
  phone: { width: 375, height: 812 },
  tablet: { width: 820, height: 1180 },
  desktop: { width: 1280, height: 800 },
} as const


/**
 * The words of each h1 a sighted person can see. `toBeVisible` passes a 1 px
 * sr-only clip, so each h1's clip, visibility and box are measured instead.
 */
function visibleTitles(page: Page): Promise<string[]> {
  return page.locator('h1').evaluateAll((els) =>
    els
      .filter((el) => {
        const r = el.getBoundingClientRect()
        const s = getComputedStyle(el)
        const clipped = s.clip === 'rect(0px, 0px, 0px, 0px)' || s.clipPath.startsWith('inset(50%')
        return !clipped && s.visibility !== 'hidden' && r.width > 1 && r.height > 1 && (el.textContent ?? '').trim() !== ''
      })
      .map((el) => (el.textContent ?? '').trim()),
  )
}

/**
 * A pushed phone screen with no large title (#1246: settings screens and the
 * year page) shows its name in the 44 pt bar, which is aria-hidden, and keeps
 * one sr-only h1 for screen readers. That counts as the one title when the bar
 * shows exactly the h1's words, in full opacity, at the top of the screen.
 */
function barTitle(page: Page): Promise<string | null> {
  return page.locator('h1').evaluateAll((els) => {
    if (els.length !== 1) return null
    const words = (els[0]!.textContent ?? '').trim()
    if (!words) return null
    const shown = [...document.querySelectorAll('[aria-hidden="true"]')].some((el) => {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      return (el.textContent ?? '').trim() === words && s.opacity === '1' && s.visibility !== 'hidden' && r.width > 1 && r.height > 1 && r.top >= 0 && r.bottom <= 120
    })
    return shown ? words : null
  })
}

async function titleCount(page: Page, size: string): Promise<number> {
  const visible = (await visibleTitles(page)).length
  if (visible > 0 || size !== 'phone') return visible
  return (await barTitle(page)) ? 1 : 0
}

const soft = expect.configure({ soft: true })

test.describe('page title @smoke', () => {
  for (const route of CORE_ROUTES) {
    test(`${route} shows one visible h1 at 375, 820 and 1280`, async ({ page }) => {
      await freezeSchoolDay(page)
      await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
      for (const [size, viewport] of Object.entries(SIZES)) {
        await page.setViewportSize(viewport)
        await page.goto(route)
        // The page settles into its title; a loading frame may not have one yet.
        await soft
          .poll(() => titleCount(page, size), { message: `${route} at ${size}: exactly one visible h1`, timeout: 15_000 })
          .toBe(1)
        const [title] = await visibleTitles(page)
        if (title) await expect.soft(page.locator('h1').filter({ hasText: title }).first(), `${route} at ${size}`).toBeInViewport()
      }
    })
  }
})
