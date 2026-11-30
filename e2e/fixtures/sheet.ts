// Bottom-sheet helpers for @phone specs (Modal/Drawer with
// presentation="auto" render as `[data-sheet]` on phones).

import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'

/**
 * Resolves once the open sheet has finished sliding in (its bottom edge sits
 * on the viewport's bottom edge). Measure or drag the sheet only after this.
 */
export async function waitForSheetSettled(page: Page, scope: Page | Locator = page): Promise<Locator> {
  const panel = scope.locator('[data-sheet]').last()
  const viewport = page.viewportSize()!
  await expect
    .poll(async () => {
      const b = await panel.boundingBox()
      return b ? Math.round(b.y + b.height) : -1
    })
    .toBe(viewport.height)
  return panel
}

/** Asserts the page has no horizontal overflow. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
}
