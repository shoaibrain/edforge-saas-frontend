// spec: S12 (#796), tickets #936–#941; P-6 board (#781) is the source of truth
// fixture: e2e/fixtures/two-schools.ts (the two-school persona, #522)
//
// All schools (shell-schools-all-schools) on every width. An organization admin
// with two schools opens /schools and stays there: phone, tablet (820) and
// desktop (1280), light and dark. The school with classes still to mark leads,
// each row shows the figures served for that school, no module carries a
// badge, and the top bar's switcher opens the page from "All schools".

import type { Page } from '@playwright/test'
import { test, expect } from '../fixtures/test'
import { expectNoHorizontalOverflow } from '../fixtures/hig'
import { mockTwoSchools, paidPct, TWO_SCHOOLS } from '../fixtures/two-schools'

const WIDTHS = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'desktop', width: 1280, height: 800 },
] as const

const [secondary, basic] = TWO_SCHOOLS

const badges = (page: Page) => page.locator('[data-sidebar-badge], [data-rail-badge], [data-dock-badge]')

const rows = (page: Page) => page.getByRole('main').getByRole('region', { name: 'Schools' }).first()

// Compact, the trigger is named "School: X. Switch school"; with words it is named by what it shows (WCAG 2.5.3, S14-02).
const switcher = (page: Page) => page.getByRole('button', { name: /Switch school$/ }).first()

for (const size of WIDTHS) {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`Schools hub, two schools — ${size.name} ${size.width}, ${theme}`, () => {
      test.use({ role: 'TenantAdmin', theme, viewport: { width: size.width, height: size.height } })
      test.beforeEach(async ({ page }) => {
        await mockTwoSchools(page)
        // The theme store keeps its choice in localStorage (the cookie's theme alone left the page light).
        await page.emulateMedia({ colorScheme: theme })
        await page.addInitScript((t) => {
          window.localStorage.setItem('edforge-theme', JSON.stringify({ state: { theme: t }, version: 0 }))
        }, theme)
      })

      test('/schools stays the hub with both schools, no sideways scroll and no badge', async ({ page }, info) => {
        test.slow() // the first visit may wait on the dev server's first build
        // Off the hub the active school's open classrooms carry a badge (S12-05 hides it on /schools only).
        if (size.width >= 768) {
          await page.goto('/home')
          await expect(switcher(page)).toBeVisible({ timeout: 45_000 })
          await expect(badges(page).first()).toBeVisible({ timeout: 20_000 })
        }
        await page.goto('/schools')
        await expect(page.getByRole('heading', { level: 1, name: 'All schools' })).toBeVisible({ timeout: 45_000 })
        await expect(page).toHaveURL(/\/schools$/)
        for (const s of TWO_SCHOOLS) await expect(page.getByRole('main').getByText(s.name, { exact: true }).first()).toBeVisible()
        await expect(page).not.toHaveURL(/\/settings/)
        await expectNoHorizontalOverflow(page)
        await expect(badges(page)).toHaveCount(0)
        if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/)
        else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
        await page.screenshot({ path: info.outputPath(`schools-${size.width}-${theme}.png`), fullPage: true })
      })

      if (size.width < 768) return

      test('the school with classes to mark leads, and each row shows its own figures', async ({ page }) => {
        await page.goto('/schools')
        const short = secondary.name.split(' ')[0]
        await expect(page.getByRole('heading', { level: 2, name: `${short} needs you first` })).toBeVisible({ timeout: 45_000 })
        const list = rows(page)
        await expect(list.getByText(`${paidPct(secondary)}%`, { exact: true })).toBeVisible()
        await expect(list.getByText(`${paidPct(basic)}%`, { exact: true })).toBeVisible()
        await expect(list.getByText(/^EdForge E2E (Secondary|Basic) School$/)).toHaveText([secondary.name, basic.name])
        await expect(list.getByText('Nothing waiting', { exact: true })).toHaveCount(1)
        await expect(page.getByRole('navigation', { name: /breadcrumb/i })).toHaveCount(0)
      })

      test('the switcher’s All schools opens the hub; a school opens its Academics', async ({ page }) => {
        await page.goto('/home')
        await expect(switcher(page)).toBeVisible({ timeout: 20_000 })
        const before = (await switcher(page).textContent()) ?? ''
        await switcher(page).click()
        const menu = page.getByRole('menu')
        await menu.getByRole('menuitem', { name: /^All schools/ }).click()
        await expect(page).toHaveURL(/\/schools$/)
        await expect(page.getByRole('heading', { level: 1, name: 'All schools' })).toBeVisible()
        await expect(switcher(page)).toHaveAccessibleName(/All schools.*Switch school$/)

        // On the hub, All schools is the current entry and no school is; picking one opens it.
        await switcher(page).click()
        await expect(menu.getByRole('menuitem', { name: /^All schools/ })).toHaveAttribute('aria-current', 'page')
        await expect(menu.getByRole('menuitem', { name: /^All schools/ }).getByRole('img', { name: 'Current school' })).toBeVisible()
        await expect(menu.getByRole('img', { name: 'Current school' })).toHaveCount(1)
        const other = TWO_SCHOOLS.find((s) => !before.includes(s.name)) ?? basic
        await menu.getByRole('menuitem', { name: new RegExp(`^${other.name}`) }).click()
        await expect(page).toHaveURL(/\/academics/)
        await expect(switcher(page)).toHaveAccessibleName(new RegExp(`${other.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*Switch school$`))
      })
    })
  }
}
