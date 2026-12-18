/**
 * The desktop sidebar folds to the icon rail and back (Round 4 C-10): the
 * header's toggle and ⌘\ / Ctrl+\ do it, the choice survives a reload, and the
 * calendar folds it by default below 1280 px so the month gets the width.
 */
import { test, expect } from '../../fixtures/test'
import { mockSchoolAtScale } from '../../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../../fixtures/core-routes'

const rail = (page: import('@playwright/test').Page) => page.locator('aside[data-shell-sidebar][data-folded]')
const toggle = (page: import('@playwright/test').Page) => page.locator('[data-sidebar-toggle]')

test.describe('collapsible desktop sidebar @smoke', () => {
  test.beforeEach(async ({ page }) => {
    await freezeSchoolDay(page)
    await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
  })

  test('the toggle folds it, a reload keeps the choice, the shortcut opens it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/home')
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(rail(page)).toHaveCount(0)
    await toggle(page).click()
    await expect(rail(page)).toBeVisible()
    await expect(toggle(page)).toHaveAccessibleName('Show sidebar')
    await page.reload()
    await expect(rail(page)).toBeVisible()
    await page.locator('body').press('Control+Backslash')
    await expect(rail(page)).toHaveCount(0)
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
  })

  test('the calendar folds it by default below 1280 px, not at 1280', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 800 })
    await page.goto('/calendar')
    await expect(rail(page)).toBeVisible()
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(rail(page)).toHaveCount(0)
  })

  test('a pointer tablet keeps its rail and has no toggle', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 })
    await page.goto('/home')
    await expect(rail(page)).toBeVisible()
    await expect(toggle(page)).toHaveCount(0)
    await expect(page.locator('[data-dock]')).toHaveCount(0)
  })
})

test.describe('a touch tablet @smoke', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 820, height: 1180 } })

  test.beforeEach(async ({ page }) => {
    await freezeSchoolDay(page)
    await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
  })

  test('gets the dock, not the rail or the sidebar, and has no toggle', async ({ page }) => {
    await page.goto('/home')
    await expect(page.locator('[data-dock="root"]')).toBeVisible()
    await expect(rail(page)).toHaveCount(0)
    await expect(page.locator('aside[data-shell-sidebar]')).toHaveCount(0)
    await expect(toggle(page)).toHaveCount(0)
  })
})
