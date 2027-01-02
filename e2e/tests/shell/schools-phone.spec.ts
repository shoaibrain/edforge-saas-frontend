// spec: #717 plan A2 T2, T2b (HIG spec §11.7, §11.16)
// seed: e2e/tests/seed.spec.ts
//
// Phones: with two to ten schools /schools is All schools (design
// shell/schools/all-schools, a tab root, no back button), never a Settings
// page; a tap on a school makes it the active one and opens its Today. A
// tablet and a desktop draw the same page (e2e/tests/schools.spec.ts) and This school with one, never
// Settings › Organization (S12-01). Runs on every phone project,
// upright or on its side; the desktop check runs where the viewport is wide.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

const tabBar = (page: Page) => page.getByRole('navigation', { name: 'Main', exact: true })

test.describe('Schools hub — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  test('the Schools tab opens All schools, not Settings @phone', async ({ page }) => {
    await page.goto('/home')
    const schools = tabBar(page).getByRole('link', { name: 'Schools' })
    test.skip((await schools.count()) === 0, 'This tenant has one school: the admin gets the principal’s tabs')
    await schools.click()
    await expect(page).toHaveURL(/\/schools$/)
    await expect(page.getByRole('banner').getByRole('heading', { level: 1, name: 'All schools' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Back to Settings' })).toHaveCount(0)
    await expect(tabBar(page).getByRole('link', { name: 'Schools' })).toHaveAttribute('aria-current', 'page')
    for (const tab of await tabBar(page).getByRole('link').all()) {
      expect(await tab.getAttribute('href')).not.toMatch(/^\/settings/)
    }
  })

  test('no sideways scroll, no table, 44px rows @phone', async ({ page }) => {
    await page.goto('/schools')
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await expectNoTable(page)
    await expectTapTargets(page.getByRole('main'))
  })

  test('a school row opens that school’s Today @phone', async ({ page }) => {
    await page.goto('/schools')
    const list = page.getByRole('region', { name: 'Schools' })
    test.skip((await list.count()) === 0, 'One-school tenant: /schools is Your school')
    await list.getByRole('button').first().click()
    await expect(page).toHaveURL(/\/home$/)
  })

  test('with one school, /schools is Your school with a way back to Today @phone', async ({ page }) => {
    await page.goto('/schools')
    const yourSchool = page.getByRole('link', { name: /Running a second branch\?/ })
    test.skip((await page.getByRole('region', { name: 'Schools' }).count()) > 0, 'Multi-school tenant: /schools is the hub')
    await expect(yourSchool).toBeVisible()
    // The page's own way back, not the dock's Today tab.
    await expect(page.getByLabel('Main content').getByRole('link', { name: 'Today' })).toHaveAttribute('href', '/home')
    await expect(page.getByRole('link', { name: 'School settings' })).toBeVisible()
  })
})

test.describe('Schools on desktop', () => {
  test.use({ role: 'TenantAdmin' })

  test('with one school, /schools opens This school, never Settings › Organization', async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) < 768, 'Desktop and tablet only')
    await page.goto('/schools')
    await expect(page).toHaveURL(/\/settings\/school$/)
    await expect(page).not.toHaveURL(/\/settings\/organization/)
  })
})
