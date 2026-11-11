// spec: docs/responsiveness-sprint-plan.md (R1 acceptance + R4 verification gate)
// seed: e2e/tests/seed.spec.ts
// Remote routes — requires served remotes (see overview.spec.ts header).
//
// Viewport matrix for the shared table toolbar and page header: at 375 /
// 768 / 1024 / 1440 the page never scrolls sideways and the search stays
// reachable. Covers the
// DataTable-hosted toolbar (students, invoices) and the standalone one
// (classrooms). Phones get the two-row layout with the Filters sheet.

import { test, expect } from '../../fixtures/test'
import type { Page } from '@playwright/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { mockFinanceApi } from '../../fixtures/finance'
import { expectNoHorizontalOverflow } from '../../fixtures/sheet'

const WIDTHS = [375, 768, 1024, 1440] as const

async function walkWidths(page: Page, path: string) {
  await page.setViewportSize({ width: WIDTHS[0], height: 812 })
  await page.goto(path)
  for (const width of WIDTHS) {
    await test.step(`${width}px`, async () => {
      await page.setViewportSize({ width, height: width < 640 ? 812 : 900 })
      const search = page.locator('[data-toolbar-search]').first()
      await expect(search).toBeVisible()
      const phone = page.locator('[data-toolbar-layout="phone"]')
      await expect(phone).toHaveCount(width < 640 ? 1 : 0)
      // Page header actions collapse to primary + "⋯" on phones.
      await expect(page.locator('[data-page-actions="phone"]')).toHaveCount(width < 640 ? 1 : 0)
      // KPI band stays visible at every width (2-column grid on phones).
      await expect(page.locator('[role="group"]:has(> [data-state])').first()).toBeVisible()
      await expectNoHorizontalOverflow(page)
    })
  }
}

test.describe('Table toolbar — viewport matrix', () => {
  test('students @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await mockAcademicsApi(page)
    await walkWidths(page, '/academics/students')
  })

  test('classrooms (standalone toolbar) @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await mockAcademicsApi(page)
    await walkWidths(page, '/academics/classrooms')
  })
})

test.describe('Table toolbar — viewport matrix (finance)', () => {
  test.use({ role: 'Accountant' })

  test('invoices @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page)
    await walkWidths(page, '/finance/invoices')
  })
})
