// AC-03: the Students list on a phone is the kit's rows, not a table. Runs in
// the phone projects (@phone). Remote route — requires served remotes.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { expectFieldFontSize, expectNoHorizontalOverflow, expectNoTable, expectTapTargets } from '../../fixtures/hig'

test.describe('Students on a phone', () => {
  test('one list of rows with search and presets, no table; a row opens the record @phone', async ({ page }) => {
    await mockAcademicsApi(page)
    const asked: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/api/academics/students?')) asked.push(r.url())
    })
    await page.goto('/academics/students')
    const row = page.getByRole('list', { name: 'Students' }).locator('[data-row-id]').filter({ hasText: 'Aarav Sharma' }).first()
    await expect(row).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('searchbox', { name: 'Search students' })).toBeVisible()
    expect(asked.some((u) => u.includes('limit=500'))).toBe(true)
    await expectNoTable(page)
    await expectNoHorizontalOverflow(page)
    await expectFieldFontSize(page)
    await expectTapTargets(row)
    await expect(page.getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'true')
    await row.click()
    await expect(page).toHaveURL(/\/academics\/students\/[^/?]+/)
  })
})
