// spec: #717 SH-01 (HIG spec §11.1 acceptance)
// seed: e2e/tests/seed.spec.ts
//
// Phones: from inside every module, each account sheet row lands on its own
// Settings page (never the module's "Page not found"), and one Back returns to
// Today, where the sheet was opened. The MFE 404 warning never fires.
// Runs on every phone project. A phone's top bar holds no account button inside
// a module (DK-16, #1558): the way there is the dock's Today, then you.

import type { Locator } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

const MODULES = ['/academics', '/finance', '/people'] as const

// The sheet (FS-9) leads to your profile from your own row, and to everything else through Settings.
const ROWS = [
  { row: 'your profile', path: '/settings/account', link: (sheet: Locator) => sheet.locator('a.am-me') },
  { row: 'Settings', path: '/settings', link: (sheet: Locator) => sheet.getByRole('link', { name: 'Settings', exact: true }) },
] as const

test.describe('Account sheet from a module — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  for (const module of MODULES) {
    for (const { row, path, link } of ROWS) {
      test(`${module} → Today → ${row} lands on ${path}, and Back returns to Today @phone`, async ({ page }) => {
        const notFound: string[] = []
        page.on('console', (message) => {
          if (message.text().includes('[MfeNotFoundBoundary]')) notFound.push(message.text())
        })

        await page.goto(module)
        await expect(page.locator('#main-content')).toBeVisible()
        await page.waitForLoadState('networkidle')
        await page.locator('[data-dock]').getByRole('button', { name: /^Today/ }).or(page.locator('[data-dock]').getByRole('link', { name: /^Today/ })).click()
        await expect.poll(() => new URL(page.url()).pathname).toBe('/home')

        await page.getByRole('button', { name: /^Your account/ }).click()
        const sheet = page.getByRole('dialog', { name: /^Your account/ })
        await expect(sheet.locator('[data-sheet]')).toBeVisible()
        await expect(sheet).not.toContainText('accountSheet.')
        await link(sheet).click()

        await expect.poll(() => new URL(page.url()).pathname).toBe(path)
        await expect(sheet).toHaveCount(0)
        await expect(page.getByTestId('mfe-not-found-boundary')).toHaveCount(0)
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()

        await page.goBack()
        await expect.poll(() => new URL(page.url()).pathname).toBe('/home')
        await expect(page.getByTestId('mfe-not-found-boundary')).toHaveCount(0)
        expect(notFound).toEqual([])
      })
    }
  }
})
