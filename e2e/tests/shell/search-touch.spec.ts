// spec: FS-17 round 2 (#1328 items 1 and 2)
// seed: e2e/tests/seed.spec.ts
//
// Search on a touch screen: tapping the dock's search circle puts focus in the
// field and keeps it there, so typing filters at once (phone and iPad). The
// open surface is marked [data-search-surface], so the dock stays up while
// its field has the keyboard. And search reads other people's records only for
// staff: a parent's or a student's search never asks for students, staff or
// invoices.

import type { Page, Request } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

const DEVICES = [
  { name: 'phone', viewport: { width: 390, height: 844 } },
  { name: 'iPad', viewport: { width: 820, height: 1180 } },
] as const

const RECORD_READ = /\/api\/(academics\/students|staff|finance\/schools\/[^/]+\/invoices)(\?|$)/

async function tapSearch(page: Page) {
  const circle = page.locator('[data-dock-search]')
  await expect(circle).toBeVisible()
  await circle.tap()
  return page.getByRole('combobox', { name: 'Search' })
}

for (const device of DEVICES) {
  test.describe(`Search on a touch ${device.name}`, () => {
    test.use({ role: 'Principal', viewport: device.viewport, hasTouch: true, isMobile: device.name === 'phone' })

    test('tapping the search circle keeps focus in the field and typing filters', async ({ page }) => {
      await page.goto('/home')
      const field = await tapSearch(page)
      await expect(field).toBeFocused()
      // On a touch screen Headless UI focuses the dialog itself a few ms after it mounts: the field must keep focus.
      await page.waitForTimeout(400)
      await expect(field).toBeFocused()
      expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('combobox')
      await expect(page.locator('[data-search-surface]')).toHaveCount(1)
      await page.keyboard.type('sett')
      await expect(field).toHaveValue('sett')
      await expect(page.getByRole('listbox', { name: 'Results' }).getByRole('option').first()).toBeVisible()
      // The iPad dock stays up while the search field has the keyboard (DK-13); the phone sheet covers it.
      if (device.name === 'iPad') await expect(page.locator('[data-dock="root"]')).toBeVisible()
    })
  })
}

for (const role of ['Parent', 'Student'] as const) {
  test.describe(`Search as a ${role.toLowerCase()}`, () => {
    test.use({ role })

    test('never reads other people’s records', async ({ page }) => {
      const reads: string[] = []
      // Their own page reads their own record (a student) or their children's (a parent),
      // scoped by the server. It comes after the session, the school and the role, so on a
      // loaded machine it can start after the network has first gone quiet: wait for that
      // read itself, then count only what happens once search is in use.
      const own = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/academics/students')
      await page.goto('/home')
      await own
      await page.waitForLoadState('networkidle')
      page.on('request', (r: Request) => {
        if (RECORD_READ.test(new URL(r.url()).pathname + new URL(r.url()).search)) reads.push(r.url())
      })
      await page.getByRole('button', { name: /^Search/ }).first().click()
      const field = page.getByRole('combobox', { name: 'Search' })
      await expect(field).toBeFocused()
      await field.pressSequentially('aarav', { delay: 40 })
      await page.waitForTimeout(800)
      expect(reads).toEqual([])
      await expect(page.getByRole('group', { name: /^(Students|Staff|Invoices)$/ })).toHaveCount(0)
    })
  })
}
