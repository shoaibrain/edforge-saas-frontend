// spec: #711 PR-4 (Apple HIG Settings on phones)
// seed: e2e/tests/seed.spec.ts
//
// Phones: /settings is a grouped inset list (headers, value previews,
// footers); a row pushes its page and "‹ Settings" comes back. Runs on the
// phone-portrait and phone-landscape projects.

import { test, expect } from '../../fixtures/test'
import { expectNoHorizontalOverflow } from '../../fixtures/sheet'

test.describe('Settings on phones — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  test('the root is a grouped list of ten rows, each at least 44px, no link twice @phone', async ({ page }) => {
    await page.goto('/settings')
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
    for (const group of ['YOU', 'THIS SCHOOL', 'ORGANIZATION']) {
      await expect(page.getByRole('heading', { level: 2, name: group })).toBeVisible()
    }
    const rows = page.getByRole('main').getByRole('listitem').getByRole('link')
    await expect(rows).toHaveCount(10)
    const hrefs = await rows.evaluateAll((els) => els.map((e) => e.getAttribute('href')))
    expect(new Set(hrefs).size).toBe(hrefs.length)
    for (const box of await rows.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) {
      expect(box).toBeGreaterThanOrEqual(44)
    }
    await expect(page.getByText('Applies to every school in your organization.')).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Sidebar navigation' })).toHaveCount(0)
    await expectNoHorizontalOverflow(page)
  })

  test('a row pushes its page; ‹ Settings comes back @phone', async ({ page }) => {
    await page.goto('/settings')
    await page.getByRole('link', { name: /^Preferences/ }).click()
    await expect(page).toHaveURL(/\/settings\/preferences/)
    const back = page.getByRole('link', { name: 'Back to Settings' })
    await expect(back).toBeVisible()
    await back.click()
    await expect(page).toHaveURL(/\/settings$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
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
