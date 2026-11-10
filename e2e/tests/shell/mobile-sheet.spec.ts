// spec: docs/responsiveness-sprint-plan.md (R3 drawers → P2 sheet mode)
// seed: e2e/tests/seed.spec.ts
//
// P2 sheet mode: every @edforge/ui Modal/Drawer renders as a bottom sheet
// below 640px (presentation="auto") and is unchanged on desktop. Exercised
// through a real shared-Modal call site: Settings → Security → Password →
// Change (ChangePasswordModal in apps/shell/src/pages/settings/security.tsx).

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

const PHONE = { width: 375, height: 812 }

/** Resolves once the sheet has finished sliding in (bottom edge settled). */
async function waitForSheetSettled(page: Page) {
  const panel = page.locator('[data-sheet]')
  await expect
    .poll(async () => {
      const b = await panel.boundingBox()
      return b ? Math.round(b.y + b.height) : -1
    })
    .toBe(PHONE.height)
  return panel
}

async function openChangePassword(page: Page) {
  await page.goto('/settings/security')
  const trigger = page.getByRole('button', { name: 'Change', exact: true }).first()
  await trigger.click()
  return trigger
}

test.describe('Sheet mode — phone', () => {
  test.use({ role: 'TenantAdmin', viewport: PHONE })

  test('shared Modal opens as a bottom sheet with a reachable footer; Esc restores focus @smoke', async ({
    page,
  }) => {
    const trigger = await openChangePassword(page)

    const dialog = page.getByRole('dialog', { name: 'Change Password' })
    await expect(dialog).toBeAttached()
    await expect(dialog.locator('[data-sheet]')).toBeVisible()

    // Slides in to rest anchored on the bottom edge, full width.
    const panel = await waitForSheetSettled(page)
    const box = (await panel.boundingBox())!
    expect(Math.round(box.x)).toBe(0)
    expect(Math.round(box.width)).toBe(PHONE.width)

    // Close button + the footer's primary action are on screen.
    await expect(dialog.getByRole('button', { name: 'Close modal' })).toBeInViewport()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeInViewport()

    // No horizontal overflow behind the sheet.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('swiping the handle down dismisses the sheet @smoke', async ({ page }) => {
    await openChangePassword(page)
    const dialog = page.getByRole('dialog', { name: 'Change Password' })
    const grab = dialog.locator('[data-sheet-grab]')
    await expect(grab).toBeVisible()
    await waitForSheetSettled(page) // measure the handle at rest, not mid-slide

    const box = (await grab.boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + 6 // the handle strip
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + 100, { steps: 5 })
    await page.mouse.move(x, y + 300, { steps: 5 })
    await page.mouse.up()

    await expect(dialog).toHaveCount(0)
  })
})

test.describe('Sheet mode — desktop unchanged', () => {
  test.use({ role: 'TenantAdmin', viewport: { width: 1280, height: 720 } })

  test('the same Modal stays a centred dialog at ≥640px @smoke', async ({ page }) => {
    await openChangePassword(page)
    const dialog = page.getByRole('dialog', { name: 'Change Password' })
    await expect(dialog.getByRole('button', { name: 'Close modal' })).toBeVisible()
    await expect(dialog.locator('[data-sheet]')).toHaveCount(0)
  })
})
