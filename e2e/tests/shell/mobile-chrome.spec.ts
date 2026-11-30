// spec: #711 PR-3 (phone chrome: tab bar, School / Account / section sheets)
// seed: e2e/tests/seed.spec.ts
//
// Runs on phone-portrait (390×844) and phone-landscape (727×400). One
// navigation system per viewport: the bottom tab bar in portrait, the tabs
// inline in a single 44px top bar in landscape; never the sidebar.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { expectNoHorizontalOverflow } from '../../fixtures/sheet'

const isLandscape = (page: Page) => (page.viewportSize()?.height ?? 0) <= 500
const tabBar = (page: Page) => page.getByRole('navigation', { name: 'Main', exact: true })

test.describe('Phone chrome — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  test('one navigation system, five tabs, 44px targets, no overflow @phone', async ({ page }) => {
    await page.goto('/home')
    const nav = tabBar(page)
    await expect(nav).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Sidebar navigation' })).toHaveCount(0)

    await expect(nav.getByRole('link')).toHaveText(['Home', 'Academics', 'People', 'Finance', 'Settings'])
    await expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    for (const box of await nav.getByRole('link').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.width).toBeGreaterThanOrEqual(44)
    }

    const viewport = page.viewportSize()!
    const header = page.getByRole('banner')
    const headerBox = (await header.boundingBox())!
    if (isLandscape(page)) {
      await expect(header.getByRole('navigation', { name: 'Main', exact: true })).toBeVisible()
      expect(headerBox.height / viewport.height).toBeLessThanOrEqual(0.2)
    } else {
      const navBox = (await nav.boundingBox())!
      expect(Math.round(navBox.y + navBox.height)).toBe(viewport.height)
    }
    await expectNoHorizontalOverflow(page)
  })

  test('the school name opens the School sheet @phone', async ({ page }) => {
    await page.goto('/home')
    await page.getByRole('button', { name: /Switch school/ }).click()
    const sheet = page.getByRole('dialog', { name: 'All schools' })
    await expect(sheet.locator('[data-sheet]')).toBeVisible()
    await expect(sheet.getByRole('link', { name: 'Manage schools' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
  })

  test('the avatar opens the Account sheet @phone', async ({ page }) => {
    await page.goto('/home')
    await page.getByRole('button', { name: /^Your account/ }).click()
    const sheet = page.getByRole('dialog', { name: /^Your account/ })
    await expect(sheet.locator('[data-sheet]')).toBeVisible()
    await expect(sheet.getByText('Appearance')).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Sign out' })).toBeVisible()
  })

  test('a module tab opens the module; its title lists the sections @phone', async ({ page }) => {
    await page.goto('/home')
    await tabBar(page).getByRole('link', { name: 'Academics' }).click()
    await expect(page).toHaveURL(/\/academics/)
    await expect(tabBar(page).getByRole('link', { name: 'Academics' })).toHaveAttribute('aria-current', 'page')
    await page.getByRole('button', { name: /^Academics sections/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Academics' })
    await expect(sheet.getByRole('link', { name: 'Classrooms' })).toBeVisible()
    await sheet.getByRole('link', { name: 'Classrooms' }).click()
    await expect(page).toHaveURL(/\/academics\/classrooms/)
    await expect(sheet).toHaveCount(0)
  })
})

test.describe('Phone chrome — teacher', () => {
  test.use({ role: 'Teacher' })

  test('a teacher gets no Finance tab @phone', async ({ page }) => {
    await page.goto('/home')
    await expect(tabBar(page)).toBeVisible()
    await expect(tabBar(page).getByRole('link', { name: 'Finance' })).toHaveCount(0)
  })
})

test.describe('Phone chrome — parent', () => {
  test.use({ role: 'Parent' })

  test('overflow goes behind More, so Fee Payments stays reachable @phone', async ({ page }) => {
    await page.goto('/home')
    await tabBar(page).getByRole('button', { name: 'More' }).click()
    const sheet = page.getByRole('dialog', { name: 'More' })
    await expect(sheet.getByRole('link', { name: 'Fee Payments' })).toBeVisible()
  })
})

test.describe('Desktop chrome unchanged', () => {
  test.use({ role: 'TenantAdmin', viewport: { width: 1280, height: 720 } })

  test('desktop keeps the sidebar and has no tab bar or hamburger @smoke', async ({ page }) => {
    await page.goto('/home')
    await expect(page.getByRole('navigation', { name: 'Sidebar navigation' })).toBeVisible()
    await expect(tabBar(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /sidebar/i })).toHaveCount(0)
  })
})
