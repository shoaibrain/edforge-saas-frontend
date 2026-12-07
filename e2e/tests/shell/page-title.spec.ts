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

/** A school day: Monday, mid-morning in Kathmandu (the budget spec's day). */
const SCHOOL_DAY = '2026-12-07'

const SIZES = {
  phone: { width: 375, height: 812 },
  tablet: { width: 820, height: 1180 },
  desktop: { width: 1280, height: 800 },
} as const

const CORE_ROUTES = [
  '/home',
  '/academics',
  '/academics/students',
  '/academics/classrooms',
  '/academics/exams',
  '/finance',
  '/finance/payments',
  '/finance/invoices',
  '/finance/accounts',
  '/people',
  '/people/staff',
  '/people/leave',
  '/settings/school',
  '/academics/setup/year',
  '/calendar',
]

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

const soft = expect.configure({ soft: true })

test.describe('page title @smoke', () => {
  for (const route of CORE_ROUTES) {
    test(`${route} shows one visible h1 at 375, 820 and 1280`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(`${SCHOOL_DAY}T05:15:00Z`))
      await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
      for (const [size, viewport] of Object.entries(SIZES)) {
        await page.setViewportSize(viewport)
        await page.goto(route)
        // The page settles into its title; a loading frame may not have one yet.
        await soft
          .poll(async () => (await visibleTitles(page)).length, { message: `${route} at ${size}: exactly one visible h1`, timeout: 15_000 })
          .toBe(1)
        const [title] = await visibleTitles(page)
        if (title) await expect.soft(page.locator('h1').filter({ hasText: title }).first(), `${route} at ${size}`).toBeInViewport()
      }
    })
  }
})
