// spec: #717 SH-01 (HIG spec §11.1 acceptance)
// seed: e2e/tests/seed.spec.ts
//
// Phones: from inside every module, each account sheet row lands on its own
// Settings page (never the module's "Page not found"), and one Back returns to
// the module page the sheet was opened on. The MFE 404 warning never fires.
// Runs on phone-landscape, where the avatar sits in every module's top bar.
// Upright, a module's dock leads back to Today and the account circle is on
// Level 1 only (#756 §4.2, #759).

import type { Locator } from '@playwright/test'
import { test, expect } from '../../fixtures/test'

const MODULES = ['/academics', '/finance', '/people'] as const

// An organization admin's sheet sets the school up (School setup, Finance, Organization);
// their own Profile and Security are under All settings.
const ROWS = [
  { row: 'People & access', path: '/settings/organization/access', link: (sheet: Locator) => sheet.getByRole('link', { name: 'People & access' }) },
  { row: 'Roles', path: '/settings/organization/roles', link: (sheet: Locator) => sheet.getByRole('link', { name: 'Roles' }) },
  { row: 'All settings', path: '/settings', link: (sheet: Locator) => sheet.getByRole('link', { name: 'All settings' }) },
] as const

test.describe('Account sheet from a module — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  for (const module of MODULES) {
    for (const { row, path, link } of ROWS) {
      test(`${module} → ${row} lands on ${path}, and Back returns to the module @phone`, async ({ page }) => {
        const notFound: string[] = []
        page.on('console', (message) => {
          if (message.text().includes('[MfeNotFoundBoundary]')) notFound.push(message.text())
        })

        test.skip((page.viewportSize()?.height ?? 0) > 500, 'Upright, the account circle is on Level 1 only')
        await page.goto(module)
        await expect(page.locator('#main-content')).toBeVisible()
        await page.waitForLoadState('networkidle')
        const start = new URL(page.url()).pathname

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
        await expect.poll(() => new URL(page.url()).pathname).toBe(start)
        await expect(page.getByTestId('mfe-not-found-boundary')).toHaveCount(0)
        expect(notFound).toEqual([])
      })
    }
  }
})
