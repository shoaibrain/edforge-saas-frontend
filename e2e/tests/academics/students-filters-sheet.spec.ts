// spec: docs/responsiveness-sprint-plan.md (R1 — toolbar "Filters sheet")
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// Below 640px the table toolbar is two rows: full-width search + a
// "Filters" button, then the status presets as a scrolling chip rail. Every
// other filter lives in a bottom sheet opened from "Filters". Driven through
// the real students list.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { PHONE, expectNoHorizontalOverflow, waitForSheetSettled } from '../../fixtures/sheet'

test.describe('Students toolbar — phone Filters sheet', () => {
  test.use({ viewport: PHONE })

  test('chip rail switches presets; filters live in a sheet with a count badge @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await mockAcademicsApi(page)
    await page.goto('/academics/students')

    const search = page.getByPlaceholder(/search/i).first()
    await expect(search).toBeVisible()
    await expect(page.locator('[data-card-list]')).toBeVisible()
    await expectNoHorizontalOverflow(page)

    // Presets: a chip rail, not a dropdown. One tap switches.
    const rail = page.locator('[role="tablist"][data-variant="chips"]')
    await expect(rail).toBeVisible()
    const activeChip = rail.getByRole('tab', { name: /^Active/ })
    await activeChip.click()
    await expect(activeChip).toHaveAttribute('aria-selected', 'true')

    // Filters: no inline selects; one button opens a bottom sheet.
    await expect(page.getByRole('button', { name: 'More filters' })).toHaveCount(0)
    const filters = page.locator('[data-filters-trigger]')
    await expect(filters).toBeVisible()
    await expect(filters.locator('[data-filters-count]')).toHaveCount(0)
    await filters.click()

    const sheet = page.getByRole('dialog', { name: 'Filters' })
    await expect(sheet).toBeVisible()
    await waitForSheetSettled(page)
    await expect(sheet.getByRole('button', { name: 'Grade' })).toBeVisible()

    // Pick a status inside the sheet — applies live, badge counts it.
    await sheet.getByRole('button', { name: 'Status' }).click()
    await page.getByRole('option', { name: 'Inactive' }).click()
    await expect(filters.locator('[data-filters-count]')).toHaveText('1')

    // Clear all resets; Show results closes.
    await sheet.getByRole('button', { name: 'Clear all' }).click()
    await expect(filters.locator('[data-filters-count]')).toHaveCount(0)
    await sheet.getByRole('button', { name: 'Show results' }).click()
    await expect(sheet).toBeHidden()
    await expectNoHorizontalOverflow(page)
  })
})
