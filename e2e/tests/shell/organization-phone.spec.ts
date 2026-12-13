// spec: #717 A1 S1 (spec §11.2, SH-02, SH-09)
// seed: e2e/tests/seed.spec.ts
//
// Phones: /settings/organization is a grouped list, never a table. The
// authority and groups come first; one group per district; New school and
// Add district sit in the bar's More menu. Written for #717 A1; not run yet
// (GitHub Actions is refused).

import { test, expect } from '../../fixtures/test'
import { expectNoHorizontalOverflow } from '../../fixtures/sheet'
import { expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('Organization on phones — organization admin', () => {
  test.use({ role: 'TenantAdmin' })

  test('no table, no sideways scroll, 44px rows @phone', async ({ page }) => {
    await page.goto('/settings/organization')
    await expect(page.getByRole('link', { name: 'Settings', exact: true })).toBeVisible()
    await expect(page.getByRole('searchbox')).toBeVisible()
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectTapTargets(page.getByRole('main').getByRole('listitem'))
  })

  test('the authority and groups come first, before the schools @phone', async ({ page }) => {
    await page.goto('/settings/organization')
    const first = page.getByRole('main').getByRole('listitem').first()
    await expect(first).toContainText(/Education authority|State education agency/)
  })

  test('the summary never starts with a dot (SH-09) @phone', async ({ page }) => {
    await page.goto('/settings/organization')
    await expect(page.getByText(/^ · /)).toHaveCount(0)
  })

  test('New school is in the More menu and a school row opens the school @phone', async ({ page }) => {
    await page.goto('/settings/organization')
    await page.getByRole('button', { name: 'Add to the organization' }).click()
    await expect(page.getByRole('menuitem', { name: 'New school' })).toBeVisible()
    await page.keyboard.press('Escape')
    const school = page.getByRole('main').getByRole('listitem').getByRole('link').first()
    await school.click()
    await expect(page).toHaveURL(/\/settings\/(school|organization\/schools\/)/)
  })
})
