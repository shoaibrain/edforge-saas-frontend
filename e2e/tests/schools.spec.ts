// spec: design shell/schools/all-schools (2.0.6), SC-9
// fixture: e2e/fixtures/two-schools.ts (the two-school persona, #522)
//
// All schools on every width. An organization admin with two schools opens
// /schools and stays there: phone, tablet (820) and desktop (1280), light and
// dark. Each row carries the figures served for that school, the one with
// classes not taken is named first, and the sidebar's switcher opens the page
// from "All schools".

import type { Page } from '@playwright/test'
import { test, expect } from '../fixtures/test'
import { expectNoHorizontalOverflow } from '../fixtures/hig'
import { mockTwoSchools, paidPct, TWO_SCHOOLS } from '../fixtures/two-schools'
import { E2E_TENANT } from '../fixtures/role-data.mjs'

const WIDTHS = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'desktop', width: 1280, height: 800 },
] as const

const [secondary, basic] = TWO_SCHOOLS

/** One staff leave waiting in the approvals inbox, with the switch that reads it on. */
async function mockLeaveWaiting(page: Page) {
  await page.route('**/api/tenants/my/settings?include=switches', (route) =>
    route.fulfill({ json: { featureSwitches: { acadApprovalsInbox: true } } }),
  )
  await page.route('**/api/academics/approvals/inbox**', (route) =>
    route.fulfill({ json: { items: [], total: 1, counts: { staff_leave: 1 }, unavailable: [], notForCaller: [], switchedOff: [] } }),
  )
}

const badges = (page: Page) => page.locator('[data-sidebar-badge], [data-rail-badge], [data-dock-badge]')

const rows = (page: Page) => page.getByRole('region', { name: 'Schools' })

// It is named by the school it shows, then what it does (WCAG 2.5.3, S14-02).
// Since the design 2 frame (#1637) it heads the sidebar, not the top bar.
const switcher = (page: Page) => page.getByRole('button', { name: /switch school$/i })

for (const size of WIDTHS) {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(`All schools, two schools — ${size.name} ${size.width}, ${theme}`, () => {
      test.use({ role: 'TenantAdmin', theme, viewport: { width: size.width, height: size.height } })
      test.beforeEach(async ({ page }) => {
        await mockTwoSchools(page)
        // The theme store keeps its choice in localStorage (the cookie's theme alone left the page light).
        await page.emulateMedia({ colorScheme: theme })
        await page.addInitScript((t) => {
          window.localStorage.setItem('edforge-theme', JSON.stringify({ state: { theme: t }, version: 0 }))
        }, theme)
      })

      test('/schools stays All schools with both schools, no sideways scroll and no badge', async ({ page }, info) => {
        test.slow() // the first visit may wait on the dev server's first build
        // An admin's one figure is People's leave waiting, drawn only from an inbox a page has already read:
        // the frame never asks for it itself, and the hub shows none (S12-05).
        const inboxReads: string[] = []
        page.on('request', (r) => {
          if (r.url().includes('/academics/approvals/inbox')) inboxReads.push(r.url())
        })
        if (size.width >= 768) {
          await mockLeaveWaiting(page)
          await page.goto('/home')
          await expect(switcher(page)).toBeVisible({ timeout: 45_000 })
          await expect(badges(page)).toHaveCount(0)
        }
        await page.goto('/schools')
        await expect(page.getByRole('heading', { level: 1, name: 'All schools' })).toBeVisible({ timeout: 45_000 })
        await expect(page).toHaveURL(/\/schools$/)
        for (const s of TWO_SCHOOLS) await expect(page.getByRole('main').getByText(s.name, { exact: true }).first()).toBeVisible()
        await expect(page).not.toHaveURL(/\/settings/)
        await expectNoHorizontalOverflow(page)
        await expect(badges(page)).toHaveCount(0)
        expect(inboxReads).toEqual([])
        if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/)
        else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
        await page.screenshot({ path: info.outputPath(`schools-${size.width}-${theme}.png`), fullPage: true })
      })

      if (size.width < 768) return

      test('each row shows the figures served for that school, the one needing you first', async ({ page }) => {
        await page.goto('/schools')
        const list = rows(page)
        await expect(list).toBeVisible()
        for (const school of [secondary, basic]) {
          const row = list.getByRole('button', { name: new RegExp(`^${school.name}`) })
          await expect(row).toContainText(`${Math.round((school.today.present / school.today.marked) * 100)}%in today`)
          await expect(row).toContainText(`${paidPct(school)}%fees paid`)
        }
        // The Secondary still has classrooms to mark, so it leads: read once each school's figures are in.
        await expect(list.getByText(/^EdForge E2E (Secondary|Basic) School$/)).toHaveText([secondary.name, basic.name])
        await expect(page.getByRole('main').getByRole('heading', { level: 2, name: /needs you first$/ })).toBeVisible()
      })

      test('the switcher’s All schools opens the page; a school opens its Academics', async ({ page }) => {
        await page.goto('/home')
        await expect(switcher(page)).toBeVisible({ timeout: 20_000 })
        const before = (await switcher(page).textContent()) ?? ''
        await switcher(page).click()
        const menu = page.getByRole('menu')
        await menu.getByRole('menuitem', { name: /^All schools/ }).click()
        await expect(page).toHaveURL(/\/schools$/)
        await expect(page.getByRole('heading', { level: 1, name: 'All schools' })).toBeVisible()
        await expect(switcher(page)).toHaveAccessibleName(/All schools.*switch school$/i)

        // On the hub, All schools is the current entry and no school is; picking one opens it.
        await switcher(page).click()
        await expect(menu.getByRole('menuitem', { name: /^All schools/ })).toHaveAttribute('aria-current', 'page')
        await expect(menu.getByRole('menuitem', { name: /^All schools/ }).getByRole('img', { name: 'Current school' })).toBeVisible()
        await expect(menu.getByRole('img', { name: 'Current school' })).toHaveCount(1)
        const other = TWO_SCHOOLS.find((s) => !before.includes(s.name)) ?? basic
        await menu.getByRole('menuitem', { name: new RegExp(`^${other.name}`) }).click()
        await expect(page).toHaveURL(/\/academics/)
        await expect(switcher(page)).toHaveAccessibleName(new RegExp(`${other.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*switch school$`, 'i'))
      })
    })
  }
}
