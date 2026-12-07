// spec: #711 PR-3, #717 PR-S (role tabs, account sheet, Today homes, task screens)
// seed: e2e/tests/seed.spec.ts
//
// Runs on phone-portrait (390×844) and phone-landscape (727×400). One
// navigation system per viewport: the floating glass dock in portrait (#759),
// the tabs inline in a single 44px top bar in landscape; never the sidebar.
// Each staff role gets its own 3–4 places and no Settings tab; Settings,
// language, dark mode and the school switcher live in the account sheet
// behind the dock's account circle (the avatar in landscape).

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { expectNoHorizontalOverflow } from '../../fixtures/sheet'

const isLandscape = (page: Page) => (page.viewportSize()?.height ?? 0) <= 500
const tabBar = (page: Page) => page.getByRole('navigation', { name: 'Main', exact: true })

test.describe('Phone chrome — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  test('one navigation system, the admin’s four tabs, 44px targets, no overflow @phone', async ({ page }) => {
    await page.goto('/home')
    const nav = tabBar(page)
    await expect(nav).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Sidebar navigation' })).toHaveCount(0)

    // A dock place's text may carry its badge count.
    await expect(nav.getByRole('link')).toHaveText([/Today/, /Academics/, /People/, /Finance/])
    await expect(nav.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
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
      // The dock floats 28 px above the bottom edge, clear of the home indicator.
      const dock = (await page.locator('[data-dock="root"]').boundingBox())!
      expect(Math.round(dock.y + dock.height)).toBe(viewport.height)
      const navBox = (await nav.boundingBox())!
      expect(Math.round(viewport.height - (navBox.y + navBox.height))).toBeGreaterThanOrEqual(28)
    }
    await expectNoHorizontalOverflow(page)
  })

  test('Home is titled Today upright, with no date or switcher (SH-2); on its side the school, named "Today, {school}"; no greeting @phone', async ({ page }) => {
    await page.goto('/home')
    if (isLandscape(page)) {
      const title = page.getByRole('banner').getByRole('heading', { level: 1, name: /^Today, / })
      await expect(title).toBeVisible()
      await expect(title).not.toHaveText(/^Today/)
    } else {
      const title = page.getByRole('banner').getByRole('heading', { level: 1, name: 'Today', exact: true })
      await expect(title).toBeVisible()
      await expect(page.getByRole('banner').getByRole('button')).toHaveCount(0)
      await expect(page.getByRole('group', { name: 'Today at a glance' })).toBeVisible()
    }
    await expect(page.getByText(/Good (morning|afternoon|evening)/i)).toHaveCount(0)
    await expect(page.locator('[data-page="phone-today"]')).toBeVisible()
  })

  test('the account circle (the avatar in landscape) opens the account sheet, which holds the school switcher @phone', async ({ page }) => {
    await page.goto('/home')
    await expect(page.getByRole('banner').getByRole('button', { name: /Switch school/ })).toHaveCount(0)
    await page.getByRole('button', { name: isLandscape(page) ? /^Your account/ : 'Account', exact: !isLandscape(page) }).click()
    const sheet = page.getByRole('dialog', { name: /^Your account/ })
    await expect(sheet.locator('[data-sheet]')).toBeVisible()
    await expect(sheet.getByRole('group', { name: 'Language' })).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Dark mode' })).toBeVisible()
    await expect(sheet.getByRole('link', { name: 'All settings' })).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Sign out' })).toBeVisible()

    await sheet.getByRole('button', { name: /\d+ schools\b/ }).click()
    await expect(sheet.getByRole('heading', { name: 'Choose a school' })).toBeVisible()
    await expect(sheet.getByRole('link', { name: 'Manage schools' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
  })

  test('a module tab opens the module; the dock (upright) or the title (on its side) lists the sections @phone', async ({ page }) => {
    await page.goto('/home')
    await tabBar(page).getByRole('link', { name: /^Finance/ }).click()
    await expect(page).toHaveURL(/\/finance/)
    if (isLandscape(page)) {
      await expect(tabBar(page).getByRole('link', { name: 'Finance' })).toHaveAttribute('aria-current', 'page')
      await page.getByRole('button', { name: /^Finance sections/ }).click()
      await expect(page.getByRole('dialog', { name: 'Finance' })).toBeVisible()
    } else {
      // Upright, the module's own places take the dock, behind the lead circle back to Today; the title opens nothing (SH-4).
      const dock = page.getByRole('navigation', { name: 'Finance sections' })
      await expect(dock.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('button', { name: /^Back to Today/ })).toBeVisible()
      await expect(page.getByRole('button', { name: /^Finance sections/ })).toHaveCount(0)
    }
  })

  test('a task screen hides the tabs @phone', async ({ page }) => {
    await page.goto('/finance/payments/record')
    await expect(page.getByRole('banner')).toBeVisible()
    await expect(tabBar(page)).toHaveCount(0)
  })
})

test.describe('Phone chrome — principal', () => {
  test.use({ role: 'Principal' })

  test('a principal gets Today, Academics and People, and no Finance place (P-4) @phone', async ({ page }) => {
    await page.goto('/home')
    await expect(tabBar(page).getByRole('link')).toHaveText([/Today/, /Academics/, /People/])
  })
})

test.describe('Phone chrome — teacher', () => {
  test.use({ role: 'Teacher' })

  test('a teacher gets Today, Classes and Students, and no Finance tab @phone', async ({ page }) => {
    await page.goto('/home')
    await expect(tabBar(page).getByRole('link')).toHaveText([/Today/, /Classes/, /Students/])
  })
})

test.describe('Phone chrome — accountant', () => {
  test.use({ role: 'Accountant' })

  test('the accountant’s Home opens on taking a payment: the lead card upright, the counter search on its side @phone', async ({ page }) => {
    await page.goto('/home')
    await expect(tabBar(page).getByRole('link')).toHaveText([/Today/, /Payments/, /Accounts/])
    if (isLandscape(page)) {
      await expect(page.getByRole('searchbox', { name: 'Find a student by name or number' })).toBeVisible()
    } else {
      await expect(page.getByRole('link', { name: 'Find a student' })).toHaveAttribute('href', '/finance/accounts')
    }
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
