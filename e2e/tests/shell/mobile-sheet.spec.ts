// spec: #711 PR-1 (opt-in sheet presentation)
// seed: e2e/tests/seed.spec.ts
//
// Settings → Security → Change password opts into presentation="auto": a
// bottom sheet on phones (portrait 390×844 and landscape 727×400, via the
// phone-* projects), unchanged centred dialog on desktop.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { waitForSheetSettled, expectNoHorizontalOverflow } from '../../fixtures/sheet'

async function openChangePassword(page: Page) {
  await page.goto('/settings/security')
  const trigger = page.getByRole('button', { name: 'Change password', exact: true }).first()
  await trigger.click()
  return trigger
}

test.describe('Sheet presentation — phone', () => {
  test.use({ role: 'TenantAdmin' })

  test('opens as a full-width bottom sheet with a reachable footer; Esc restores focus @phone', async ({ page }) => {
    const trigger = await openChangePassword(page)

    const dialog = page.getByRole('dialog', { name: 'Change password' })
    await expect(dialog.locator('[data-sheet]')).toBeVisible()

    const panel = await waitForSheetSettled(page)
    const box = (await panel.boundingBox())!
    expect(Math.round(box.x)).toBe(0)
    expect(Math.round(box.width)).toBe(page.viewportSize()!.width)

    await expect(dialog.getByRole('button', { name: 'Close modal' })).toBeInViewport()
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeInViewport()
    await expectNoHorizontalOverflow(page)

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('fields render at 16px so iOS does not zoom on focus @phone', async ({ page }) => {
    await openChangePassword(page)
    const dialog = page.getByRole('dialog', { name: 'Change password' })
    const sizes = await dialog.locator('input:not([type="checkbox"])').evaluateAll((els) =>
      els.map((el) => parseFloat(getComputedStyle(el).fontSize)),
    )
    expect(sizes.length).toBeGreaterThan(0)
    for (const size of sizes) expect(size).toBeGreaterThanOrEqual(16)
  })

  test('swiping the handle down dismisses the sheet @phone', async ({ page }) => {
    await openChangePassword(page)
    const dialog = page.getByRole('dialog', { name: 'Change password' })
    const grab = dialog.locator('[data-sheet-grab]')
    await expect(grab).toBeVisible()
    await waitForSheetSettled(page)

    const box = (await grab.boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + 6
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + 100, { steps: 5 })
    await page.mouse.move(x, y + 300, { steps: 5 })
    await page.mouse.up()

    await expect(dialog).toHaveCount(0)
  })
})

test.describe('Sheet presentation — desktop unchanged', () => {
  test.use({ role: 'TenantAdmin', viewport: { width: 1280, height: 720 } })

  test('the same Modal stays a centred dialog on desktop @smoke', async ({ page }) => {
    await openChangePassword(page)
    const dialog = page.getByRole('dialog', { name: 'Change password' })
    await expect(dialog.getByRole('button', { name: 'Close modal' })).toBeVisible()
    await expect(dialog.locator('[data-sheet]')).toHaveCount(0)
  })
})
