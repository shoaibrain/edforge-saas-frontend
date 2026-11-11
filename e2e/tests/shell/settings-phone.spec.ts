// spec: docs/responsiveness-sprint-plan.md (settings pages — phone check)
// seed: e2e/tests/seed.spec.ts
//
// Settings at 375px: nothing scrolls sideways on any page; Security Policies
// is list → detail (a role opens its permission matrix in a sheet) and its
// User Assignments panel stacks above the table; theme options are one per
// row; Access uses the shared phone toolbar; Account never shows "undefined".

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { mockPeopleApi } from '../../fixtures/people'
import { PHONE, expectNoHorizontalOverflow, waitForSheetSettled } from '../../fixtures/sheet'

const ROUTES = [
  '/settings',
  '/settings/account',
  '/settings/preferences',
  '/settings/security',
  '/settings/notifications',
  '/settings/workspace',
  '/settings/access',
  '/settings/security-policies',
  '/settings/branding',
  '/settings/organization',
  '/settings/organization/schools/new',
]

test.describe('Settings — phone', () => {
  test.use({ viewport: PHONE })

  test.beforeEach(async ({ page }) => {
    await mockAcademicsApi(page)
    await mockPeopleApi(page)
  })

  test('no settings page scrolls sideways @smoke', async ({ page }) => {
    test.setTimeout(120_000)
    for (const route of ROUTES) {
      await test.step(route, async () => {
        await page.goto(route)
        await expect(page.locator('main, [role="main"]').first()).toBeVisible()
        await page.waitForTimeout(400)
        await expectNoHorizontalOverflow(page)
      })
    }
  })

  test('security policies: role list opens the permission matrix in a sheet @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await page.goto('/settings/security-policies')
    const teacher = page.getByRole('button', { name: /^Teacher\b/ })
    await expect(teacher).toBeVisible()
    // The role list uses the full width (no squeezed side-by-side panes).
    const box = (await teacher.boundingBox())!
    expect(box.width).toBeGreaterThan(PHONE.width * 0.8)

    await teacher.click()
    const sheet = page.getByRole('dialog', { name: 'Teacher' })
    await expect(sheet).toBeVisible()
    await waitForSheetSettled(page)
    const table = sheet.locator('table')
    await expect(table).toBeVisible()
    expect((await table.boundingBox())!.width).toBeGreaterThan(200)
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()

    // User Assignments: the summary panel stacks above the table.
    await page.getByRole('button', { name: /User Assignments/ }).click()
    const aside = page.locator('aside').first()
    await expect(aside).toBeVisible()
    expect((await aside.boundingBox())!.width).toBeGreaterThan(PHONE.width * 0.8)
    await expectNoHorizontalOverflow(page)
  })

  test('preferences: theme options are one per row and fit @smoke', async ({ page }) => {
    await page.goto('/settings/preferences')
    const light = page.getByRole('button', { name: /^Light/ })
    const dark = page.getByRole('button', { name: /^Dark/ })
    await expect(light).toBeVisible()
    const [a, b] = [(await light.boundingBox())!, (await dark.boundingBox())!]
    expect(b.y).toBeGreaterThan(a.y + a.height - 1)
    const clipped = await page
      .getByRole('button', { name: /^(Light|Dark|System)/ })
      .evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length)
    expect(clipped).toBe(0)
  })

  test('access: search and filters use the shared phone toolbar @smoke', async ({ page }) => {
    await page.goto('/settings/access')
    await expect(page.locator('[data-toolbar-layout="phone"]')).toBeVisible()
    await expect(page.getByPlaceholder('Search by name or email...')).toBeVisible()
    await page.locator('[data-filters-trigger]').click()
    const sheet = page.getByRole('dialog', { name: 'Filters' })
    await expect(sheet.getByRole('button', { name: 'Filter by role' })).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Filter by status' })).toBeVisible()
  })

  test('account: missing profile fields never render as "undefined" @smoke', async ({ page }) => {
    await page.goto('/settings/account')
    await expect(page.getByRole('heading').first()).toBeVisible()
    await expect(page.getByText(/undefined|Invalid Date/)).toHaveCount(0)
  })
})
