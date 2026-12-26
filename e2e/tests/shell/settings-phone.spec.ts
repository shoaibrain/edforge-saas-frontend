// spec: #711 PR-4 (Apple HIG Settings on phones), #717 A1 (G1, G2, G3, G4, G6)
// seed: e2e/tests/seed.spec.ts
//
// Phones: /settings is a pushed screen ("‹ Today") with a grouped inset list
// (headers, value previews, footers); a row pushes its page, which draws its
// own "‹ Settings" bar. Runs on the phone-portrait and phone-landscape
// projects. Written for #717 A1; not run yet (GitHub Actions is refused).

import { test, expect } from '../../fixtures/test'
import { expectNoHorizontalOverflow } from '../../fixtures/sheet'
import { expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('Settings on phones — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  test('the root is a grouped list of ten rows, each at least 44px, no link twice @phone', async ({ page }) => {
    await page.goto('/settings')
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeAttached()
    for (const group of ['YOU', 'THIS SCHOOL', 'ORGANIZATION']) {
      await expect(page.getByRole('heading', { level: 2, name: group })).toBeVisible()
    }
    const rows = page.getByRole('main').getByRole('listitem').getByRole('link')
    // The school year is set up in Academics (S2-12), which has a row here. A dev server adds an Auth Debug row that no build ships.
    await expect.poll(async () => (await rows.evaluateAll((els) => els.map((e) => e.getAttribute('href')))).filter((h) => h !== '/settings/auth-debug')).toEqual([
      '/settings/account',
      '/settings/preferences',
      '/settings/security',
      '/settings/school',
      '/settings?view=student-photos',
      '/academics/setup',
      '/settings/workspace',
      '/settings/organization',
      '/settings/organization/access',
      '/settings/audit',
    ])
    for (const box of await rows.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) {
      expect(box).toBeGreaterThanOrEqual(44)
    }
    await expect(page.getByText('Applies to every school in your organization.')).toBeVisible()
    // The way back to Today is the dock's Back circle (DK-16, #1558).
    await expect(page.locator('[data-dock] [data-dock-back]')).toHaveAccessibleName(/Today/)
    await expect(page.getByText(/Asia\/Kathmandu/)).toHaveCount(0)
    await expect(page.getByRole('complementary', { name: 'Navigation', exact: true })).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  })

  test('at 320 wide with 200% text a row value moves under its title @phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/settings')
    const row = page.getByRole('link', { name: /^Preferences/ })
    await expect(row).toBeVisible()
    await page.addStyleTag({ content: 'html{font-size:200% !important}' })
    const title = await row.getByText('Preferences', { exact: true }).boundingBox()
    const value = await row.getByText('English', { exact: true }).boundingBox()
    expect(value!.y).toBeGreaterThanOrEqual(title!.y + title!.height - 1)
  })

  test('a row pushes its page; ‹ Settings comes back @phone', async ({ page }) => {
    await page.goto('/settings')
    await page.getByRole('link', { name: /^Preferences/ }).click()
    await expect(page).toHaveURL(/\/settings\/preferences/)
    const back = page.getByRole('link', { name: 'Settings', exact: true })
    await expect(back).toBeVisible()
    await back.click()
    await expect(page).toHaveURL(/\/settings$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeAttached()
  })
})

test.describe('Settings on phones — teacher', () => {
  test.use({ role: 'Teacher' })

  test('a teacher sees only You @phone', async ({ page }) => {
    await page.goto('/settings')
    await expect(page.getByRole('heading', { level: 2, name: 'YOU' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'ORGANIZATION' })).toHaveCount(0)
    await expect(page.getByRole('main').getByRole('listitem').getByRole('link')).toHaveCount(3)
  })
})

test.describe('Settings on phones — office staff', () => {
  test.use({ role: 'Staff' })

  test('office staff reach their own pages @phone', async ({ page }) => {
    await page.goto('/settings')
    await expect(page.getByRole('heading', { level: 2, name: 'YOU' })).toBeVisible()
    await expect(page.getByRole('main').getByRole('listitem').getByRole('link')).toHaveCount(3)
    await page.getByRole('link', { name: /^Preferences/ }).click()
    await expect(page).toHaveURL(/\/settings\/preferences/)
  })
})

test.describe('Settings sub-pages on phones (#711 PR-7)', () => {
  test.use({ role: 'TenantAdmin' })

  // Every sub-page names its way back to Settings: in its bar ("‹ Settings"), or, where the
  // page keeps the dock, as the dock's Back circle (DK-16, #1558). Either way it lands on Settings.
  const pages: [string, 'bar' | 'dock'][] = [
    ['/settings/account', 'dock'],
    ['/settings/preferences', 'bar'],
    ['/settings/security', 'dock'],
    ['/settings/workspace', 'bar'],
    ['/settings/school', 'bar'],
  ]
  for (const [path, where] of pages) {
    test(`${path}: no sideways scroll, 16px fields, 44px buttons @phone`, async ({ page }) => {
      await page.goto(path)
      const back =
        where === 'bar'
          ? page.getByRole('link', { name: 'Settings', exact: true })
          : page.locator('[data-dock] [data-dock-back]')
      await expect(back).toBeVisible()
      await expectNoTable(page)
      await expectNoHorizontalOverflow(page)
      const main = page.getByRole('main')
      const sizes = await main
        .locator('input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="file"]), select, textarea')
        .evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent).map((e) => parseFloat(getComputedStyle(e).fontSize)))
      for (const size of sizes) expect(size).toBeGreaterThanOrEqual(16)
      const heights = await main
        .getByRole('button')
        // A visually hidden file input (tabindex -1, opened by its visible button) is not a tap target.
        .evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent && !e.classList.contains('sr-only')).map((e) => e.getBoundingClientRect().height))
      for (const height of heights) expect(height).toBeGreaterThanOrEqual(44)
      await back.click()
      await expect(page).toHaveURL(/\/settings$/)
    })
  }
})

test.describe('Settings A1 screens on phones (#717)', () => {
  test.use({ role: 'TenantAdmin' })

  test('Preferences: segmented controls are 44px and Tell me about pushes the topics @phone', async ({ page }) => {
    await page.goto('/settings/preferences')
    await expectTapTargets(page.getByRole('group', { name: 'Language' }))
    const topics = page.getByRole('link', { name: /Tell me about/ })
    if (await topics.count()) {
      await topics.click()
      await expect(page).toHaveURL(/view=topics/)
      await expect(page.getByRole('switch').first()).toBeVisible()
    }
  })

  test('the school page shows the full name, never cut @phone', async ({ page }) => {
    await page.goto('/settings/school')
    const title = page.getByRole('heading', { level: 1 })
    await expect(title).toBeVisible()
    expect(await title.evaluate((el) => getComputedStyle(el).textOverflow)).not.toBe('ellipsis')
    await expectNoHorizontalOverflow(page)
  })

  test('the school details sheet opens from the School profile with Cancel and Save @phone', async ({ page }) => {
    await page.goto('/settings/school')
    await page.getByRole('button', { name: 'Edit school details' }).click()
    const sheet = page.getByRole('dialog', { name: 'Edit school details' })
    await expect(sheet.getByRole('button', { name: 'Cancel' })).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Save' })).toBeVisible()
    await sheet.getByRole('button', { name: 'Cancel' }).click()
    await expect(sheet).toHaveCount(0)
  })

  test('Workspace shows the time zone in plain words and no save bar until a change @phone', async ({ page }) => {
    await page.goto('/settings/workspace')
    await expect(page.getByText(/Asia\/Kathmandu/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Save for/ })).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  })
})
