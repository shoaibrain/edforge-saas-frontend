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
    if (isLandscape(page)) {
      const header = page.getByRole('banner')
      await expect(header.getByRole('navigation', { name: 'Main', exact: true })).toBeVisible()
      const headerBox = (await header.boundingBox())!
      expect(headerBox.height / viewport.height).toBeLessThanOrEqual(0.2)
    } else {
      // Upright there is no fixed top bar (#752 UI-24): the title scrolls with the page.
      await expect(page.getByRole('banner')).toHaveCount(0)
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
      // Upright the page head is part of the scrolling page, not a top bar (#752 UI-24).
      const title = page.getByRole('main').getByRole('heading', { level: 1, name: 'Today', exact: true })
      await expect(title).toBeVisible()
      await expect(page.getByRole('banner')).toHaveCount(0)
      await expect(page.getByRole('main').getByRole('button', { name: /^School: / })).toHaveCount(0)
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
    // Appearance cycles Light, Dark and Automatic (#760).
    await expect(sheet.getByRole('button', { name: /^Appearance/ })).toBeVisible()
    await expect(sheet.getByRole('link', { name: 'All settings' })).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Sign out' })).toBeVisible()

    // The mocked organization has one school: its row names it, with no Switch.
    const school = sheet.getByRole('region', { name: 'School', exact: true })
    await expect(school).toContainText('1 school in your organization')
    await expect(school.getByRole('button', { name: 'Switch school' })).toHaveCount(0)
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
    // The task screen draws its own bar with its title.
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await expect(tabBar(page)).toHaveCount(0)
    await expect(page.locator('[data-dock]')).toHaveCount(0)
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

  test('a teacher gets Today, Classrooms and Students, and no Finance tab @phone', async ({ page }) => {
    await page.goto('/home')
    await expect(tabBar(page).getByRole('link')).toHaveText([/Today/, /Classrooms/, /Students/])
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
      await expect(page.getByRole('link', { name: 'Find a student' })).toHaveAttribute('href', /^\/finance\/accounts(\?|$)/)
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

// Tablet, 768–1023 px (P-4, S7-02): the top bar and the 68 px icon rail with
// the persona's places, then Calendar and Settings; never the dock or the
// sidebar. Every rail target is at least 44 px.
const RAIL_PLACES: Array<[role: 'TenantAdmin' | 'Principal' | 'Teacher' | 'Accountant', places: Array<string | RegExp>]> = [
  ['TenantAdmin', ['Today', 'Academics', 'People', 'Finance', 'Calendar', 'Settings']],
  ['Principal', ['Today', 'Academics', 'People', 'Calendar', 'Settings']],
  // The teacher's Classes become Classrooms (S7-10).
  ['Teacher', ['Today', /^Class(es|rooms)$/, 'Students', 'Calendar', 'Settings']],
  ['Accountant', ['Today', 'Payments', 'Student accounts', 'Invoices', 'Agreements', 'Fee structures', 'Settings']],
]

const rail = (page: Page) => page.locator('[data-shell-rail]').getByRole('navigation', { name: 'Sidebar navigation' })

for (const width of [820, 1023]) {
  for (const [role, places] of RAIL_PLACES) {
    test.describe(`Tablet chrome ${width} — ${role}`, () => {
      test.use({ role, viewport: { width, height: 1180 } })

      test(`the icon rail lists the ${role}'s places, Today lit, 44px targets, no dock`, async ({ page }) => {
        await page.goto('/home')
        await expect(rail(page)).toBeVisible()
        await expect(tabBar(page)).toHaveCount(0)
        await expect(rail(page).getByRole('link')).toHaveCount(places.length)
        // A place's name may carry its badge: "Academics, 6 need you".
        const names = await rail(page).getByRole('link').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? '').replace(/, .*$/, '')))
        places.forEach((place, i) => (typeof place === 'string' ? expect(names[i]).toBe(place) : expect(names[i]).toMatch(place)))
        await expect(rail(page).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
        for (const box of await rail(page).getByRole('link').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
          expect(box.height).toBeGreaterThanOrEqual(44)
          expect(box.width).toBeGreaterThanOrEqual(44)
        }
        // The top bar: the compact school switcher and the avatar, both 44 px.
        const header = page.getByRole('banner')
        for (const target of [header.getByRole('button', { name: /^School: / }), header.getByRole('button', { name: /^Your account/ })]) {
          const box = (await target.boundingBox())!
          expect(box.height).toBeGreaterThanOrEqual(44)
          expect(box.width).toBeGreaterThanOrEqual(44)
        }
        await expectNoHorizontalOverflow(page)
      })
    })
  }
}

test.describe('Tablet chrome — inside a module', () => {
  test.use({ role: 'TenantAdmin', viewport: { width: 820, height: 1180 } })

  test("an admin's rail goes back to Today and lists Academics' places, Overview lit", async ({ page }) => {
    await page.goto('/academics')
    await expect(rail(page).getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/home')
    await expect(rail(page).getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
    await expect(rail(page).getByRole('link', { name: /^Classrooms/ })).toBeVisible()
  })
})

test.describe('Desktop chrome unchanged', () => {
  test.use({ role: 'TenantAdmin', viewport: { width: 1280, height: 720 } })

  test('desktop keeps the sidebar and has no tab bar or hamburger @smoke', async ({ page }) => {
    await page.goto('/home')
    await expect(page.getByRole('navigation', { name: 'Sidebar navigation' })).toBeVisible()
    await expect(tabBar(page)).toHaveCount(0)
    // The one sidebar control is its fold toggle (Round 4 C-10), never a hamburger menu.
    await expect(page.getByRole('button', { name: /menu/i })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Hide sidebar' })).toHaveCount(1)
  })
})
