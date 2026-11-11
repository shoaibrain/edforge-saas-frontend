// Bottom-sheet helpers for phone-viewport specs (P2 sheet mode: every
// @edforge/ui Modal/Drawer renders as `[data-sheet]` below 640px).

import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'

export const PHONE = { width: 375, height: 812 }

/**
 * Resolves once the open sheet has finished sliding in, i.e. its bottom edge
 * sits on the viewport's bottom edge. Measure or drag the sheet only after
 * this — mid-slide coordinates are stale by the time the pointer lands.
 */
export async function waitForSheetSettled(page: Page, scope: Page | Locator = page): Promise<Locator> {
  const panel = scope.locator('[data-sheet]').last()
  const viewport = page.viewportSize() ?? PHONE
  await expect
    .poll(async () => {
      const b = await panel.boundingBox()
      return b ? Math.round(b.y + b.height) : -1
    })
    .toBe(viewport.height)
  return panel
}

/** Asserts the page has no horizontal overflow behind an open sheet. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
}
