// spec: #711 PR-3, #717 PR-S (role tabs, account sheet, Today homes, task screens)
// seed: e2e/tests/seed.spec.ts
//
// Runs on phone-portrait (390×844), phone-landscape (727×400) and
// phone-small. One navigation system, the same upright and on its side (the
// kit has one phone chrome): the floating glass dock (#759); never the
// sidebar. Each staff role gets its own 3–4 places and no Settings tab;
// Settings, language, dark mode and the school switcher live in the account
// sheet behind the dock's account circle.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { expectNoHorizontalOverflow } from '../../fixtures/sheet'
import { turnMessagingOn } from '../../fixtures/network'

// The dock's capsule. The sidebar's own list is also named Main, so a page that has the sidebar is checked through `dock` and `sidebar`.
const tabBar = (page: Page) => page.getByRole('navigation', { name: 'Main', exact: true })
const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Navigation', exact: true })
const dock = (page: Page) => page.locator('[data-dock]')

test.describe('Phone chrome — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  test('one navigation system, the admin’s four tabs, 44px targets, no overflow @phone', async ({ page }) => {
    await page.goto('/home')
    const nav = tabBar(page)
    await expect(nav).toBeVisible()
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toHaveCount(0)

    // The design 2.0.5 dock (places/nav.json); a place's text may carry its badge count.
    await expect(nav.getByRole('link')).toHaveText([/Today/, /Academics/, /People/, /Finance/])
    await expect(nav.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
    for (const box of await nav.getByRole('link').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.width).toBeGreaterThanOrEqual(44)
    }

    const viewport = page.viewportSize()!
    // There is no fixed top bar (#752 UI-24): the title scrolls with the page.
    await expect(page.getByRole('banner')).toHaveCount(0)
    // The dock floats 24 px above the bottom edge, clear of the home indicator.
    const row = (await page.locator('[data-dock="root"]').boundingBox())!
    expect(Math.round(viewport.height - (row.y + row.height))).toBeGreaterThanOrEqual(24)
    const navBox = (await nav.boundingBox())!
    expect(Math.round(viewport.height - (navBox.y + navBox.height))).toBeGreaterThanOrEqual(24)
    // The account circle sits in the same dock, beside the tabs.
    await expect(page.locator('[data-dock="root"]').getByRole('button', { name: /^Your account/ })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('Home is titled Today, with no switcher (SH-2), no greeting @phone', async ({ page }) => {
    await page.goto('/home')
    // The page head is part of the scrolling page, not a top bar (#752 UI-24).
    const title = page.getByRole('main').getByRole('heading', { level: 1, name: 'Today', exact: true })
    await expect(title).toBeVisible()
    await expect(page.getByRole('banner')).toHaveCount(0)
    await expect(page.getByRole('main').getByRole('button', { name: /^School: / })).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Your usual jobs' })).toBeVisible()
    await expect(page.getByText(/Good (morning|afternoon|evening)/i)).toHaveCount(0)
  })

  test('the account circle opens the account sheet, which holds the school switcher @phone', async ({ page }) => {
    await page.goto('/home')
    await expect(page.getByRole('banner').getByRole('button', { name: /Switch school/ })).toHaveCount(0)
    await page.getByRole('button', { name: /^Your account/ }).click()
    const sheet = page.getByRole('dialog', { name: /^Your account/ })
    await expect(sheet.getByRole('heading', { name: 'Your account', exact: true })).toBeVisible()
    // Display and language opens the Display view, which ends with Language (A-15, LG-1).
    await expect(sheet.getByRole('button', { name: /^Display and language/ })).toBeVisible()
    await expect(sheet.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Sign out' })).toBeVisible()

    // The mocked organization has one school: the sheet has no school row and no Switch.
    await expect(sheet.locator('[data-account-row="school"]')).toHaveCount(0)
    await expect(sheet.getByRole('button', { name: /Switch school/ })).toHaveCount(0)
    await sheet.getByRole('button', { name: /^Display and language/ }).click()
    await expect(sheet.getByRole('radiogroup', { name: 'Appearance' })).toBeVisible()
    await sheet.getByRole('button', { name: /^Language/ }).click()
    await expect(sheet.getByRole('menu', { name: 'Language' })).toBeVisible()
    await sheet.getByRole('button', { name: 'Back to Display' }).click()
    await sheet.getByRole('button', { name: 'Back to your account' }).click()
    await expect(sheet.getByRole('button', { name: 'Sign out' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
  })

  test('a module tab opens the module, and the dock lists its sections @phone', async ({ page }) => {
    await page.goto('/home')
    await tabBar(page).getByRole('link', { name: /^Finance/ }).click()
    await expect(page).toHaveURL(/\/finance/)
    // The module's own places take the dock, behind the lead circle back to Today; the title opens nothing (SH-4).
    const sections = page.getByRole('group', { name: 'Finance', exact: true })
    await expect(sections.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('[data-dock="module"]').getByRole('button', { name: 'Today', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Finance', exact: true })).toHaveCount(0)
  })

  test('a task screen hides the tabs @phone', async ({ page }) => {
    await page.goto('/finance/counter')
    // The task screen draws its own bar with its title.
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await expect(tabBar(page)).toHaveCount(0)
    await expect(dock(page)).toHaveCount(0)
  })
})

test.describe('Phone chrome — principal', () => {
  test.use({ role: 'Principal' })

  test('a principal gets Today, Academics, People and Calendar, and no Finance place (P-4) @phone', async ({ page }) => {
    await page.goto('/home')
    await expect(tabBar(page).getByRole('link')).toHaveText([/Today/, /Academics/, /People/, /Calendar/])
  })
})

test.describe('Phone chrome — teacher', () => {
  test.use({ role: 'Teacher' })

  test('a teacher gets Today, Classes, Students and Calendar, and no Finance tab @phone', async ({ page }) => {
    await page.goto('/home')
    await expect(tabBar(page).getByRole('link')).toHaveText([/Today/, /Classes/, /Students/, /Calendar/])
  })
})

test.describe('Phone chrome — accountant', () => {
  test.use({ role: 'Accountant' })

  // The design's accountant Today leads with the counter: find a student, or take a payment.
  test('the accountant’s Home opens on taking a payment @phone', async ({ page }) => {
    await page.goto('/home')
    await expect(tabBar(page).getByRole('link')).toHaveText([/Today/, /Counter/, /Accounts/, /Calendar/])
    await expect(page.getByRole('searchbox', { name: 'Find a student to take a payment' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Take a payment' })).toHaveAttribute('href', /^\/finance\/counter(\?|$)/)
  })
})

test.describe('Phone chrome — parent', () => {
  test.use({ role: 'Parent' })

  // Kit `PLACES.parent`: a family's places fit the dock, so Fees is one tap and there is no More.
  test('Fees is a place in the dock, with no More, upright and on its side @phone', async ({ page }) => {
    await page.goto('/home')
    await expect(page).toHaveURL(/\/home$/)
    await expect(tabBar(page).getByRole('link', { name: /^Today/ })).toHaveAttribute('aria-current', 'page')
    const fees = tabBar(page).getByRole('link', { name: /^Fees/ })
    await expect(fees).toBeVisible()
    await expect(tabBar(page).getByRole('button', { name: 'More' })).toHaveCount(0)
    await fees.click()
    await expect(page).toHaveURL(/\/parent-portal\/fees/)
  })
})

// Tablet with a pointer, 768–1023 px (P-4, S7-02): the sidebar folded to the
// 68 px icon rail with the role's places (design 2.0.2, places/nav.json), Settings
// under the line, and you at its foot; never the dock. Every rail target is at
// least 44 px. A tablet held in the hand (touch, no hover) gets the dock instead;
// see the section below.
const RAIL_PLACES: Array<[role: 'TenantAdmin' | 'Principal' | 'Teacher' | 'Accountant', places: string[]]> = [
  ['TenantAdmin', ['Today', 'Academics', 'People', 'Finance', 'Calendar', 'Messages', 'Settings']],
  ['Principal', ['Today', 'Academics', 'People', 'Calendar', 'Finance', 'Messages', 'Settings']],
  ['Teacher', ['Today', 'Classes', 'Students', 'Calendar', 'Messages', 'Settings']],
  ['Accountant', ['Today', 'Counter', 'Accounts', 'Calendar', 'Payments', 'Bill students', 'Fee setup', 'Collections', 'Settings']],
]

const rail = (page: Page) => page.locator('aside[data-shell-sidebar][data-folded]')

for (const width of [820, 1023]) {
  for (const [role, places] of RAIL_PLACES) {
    test.describe(`Tablet chrome ${width} — ${role}`, () => {
      test.use({ role, viewport: { width, height: 1180 } })

      test(`the icon rail lists the ${role}'s places, Today lit, 44px targets, no dock`, async ({ page }) => {
        await turnMessagingOn(page)
        await page.goto('/home')
        await expect(sidebar(page)).toBeVisible()
        await expect(rail(page)).toBeVisible()
        expect(Math.round((await rail(page).boundingBox())!.width)).toBe(68)
        await expect(dock(page)).toHaveCount(0)
        await expect(rail(page).getByRole('link')).toHaveCount(places.length)
        // A folded place is named by its aria-label, which may carry its badge: "Academics 6, need you".
        const names = await rail(page).getByRole('link').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? '').replace(/ [^ ]+, .*$/, '')))
        expect(names).toEqual(places)
        await expect(rail(page).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
        for (const box of await rail(page).getByRole('link').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
          expect(box.height).toBeGreaterThanOrEqual(44)
          expect(box.width).toBeGreaterThanOrEqual(44)
        }
        // You, at the foot of the rail: the account button, 44 px.
        const box = (await rail(page).getByRole('button', { name: /^Your account/ }).boundingBox())!
        expect(box.height).toBeGreaterThanOrEqual(44)
        expect(box.width).toBeGreaterThanOrEqual(44)
        await expectNoHorizontalOverflow(page)
      })
    })
  }
}

test.describe('Tablet chrome — inside a module', () => {
  // Academics is one of the principal's dock places, so its pages light it (app/host.js litFor).
  test.use({ role: 'Principal', viewport: { width: 820, height: 1180 } })

  test('inside Academics the rail keeps the places and lights Academics', async ({ page }) => {
    await page.goto('/academics')
    await expect(rail(page).getByRole('link', { name: 'Academics' })).toHaveAttribute('aria-current', 'page')
    await expect(rail(page).getByRole('link', { name: 'Today' })).not.toHaveAttribute('aria-current', 'page')
    await expect(rail(page).getByRole('link', { name: 'Back to Today' })).toHaveCount(0)
    await expect(dock(page)).toHaveCount(0)
  })
})

// A tablet held in the hand (touch, no hover; D-16) gets the dock and no rail,
// whatever its width: the role's dock as the design lists it (places/nav.json).
for (const width of [820, 1023]) {
  for (const [role, tabs] of [
    ['TenantAdmin', [/Today/, /Academics/, /People/, /Finance/]],
    ['Principal', [/Today/, /Academics/, /People/, /Calendar/]],
    ['Teacher', [/Today/, /Classes/, /Students/, /Calendar/]],
    ['Accountant', [/Today/, /Counter/, /Accounts/, /Calendar/]],
  ] as const) {
    test.describe(`Touch tablet ${width} — ${role}`, () => {
      test.use({ role, viewport: { width, height: 1180 }, hasTouch: true, isMobile: true })

      test(`the ${role}'s tablet has the dock and no rail or sidebar`, async ({ page }) => {
        await page.goto('/home')
        await expect(page.locator('[data-dock="root"][data-device="ipad"]')).toBeVisible()
        await expect(sidebar(page)).toHaveCount(0)
        await expect(tabBar(page).getByRole('link')).toHaveText([...tabs])
        await expect(tabBar(page).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
        for (const box of await tabBar(page).getByRole('link').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
          expect(box.height).toBeGreaterThanOrEqual(44)
          expect(box.width).toBeGreaterThanOrEqual(44)
        }
        const me = page.locator('[data-dock="root"]').getByRole('button', { name: /^Your account/ })
        const box = (await me.boundingBox())!
        expect(box.height).toBeGreaterThanOrEqual(44)
        expect(box.width).toBeGreaterThanOrEqual(44)
        await expectNoHorizontalOverflow(page)
      })
    })
  }
}

test.describe('Desktop chrome unchanged', () => {
  test.use({ role: 'TenantAdmin', viewport: { width: 1280, height: 720 } })

  test('desktop keeps the sidebar and has no dock or hamburger @smoke', async ({ page }) => {
    await page.goto('/home')
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toBeVisible()
    await expect(dock(page)).toHaveCount(0)
    // The one sidebar control is its fold toggle (Round 4 C-10), never a hamburger menu.
    await expect(page.getByRole('button', { name: /menu/i })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Hide sidebar' })).toHaveCount(1)
  })
})
