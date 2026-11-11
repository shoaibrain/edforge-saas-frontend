// spec: docs/responsiveness-sprint-plan.md (R2 → P4 — DataTable phone card layout)
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// Below 640px the shared DataTable renders rows as stacked cards. Driven
// through the real students list: cards replace the table, nothing scrolls
// sideways, tapping a card opens the student, "Select all rows" selects
// every card, and the Sort menu (no column headers on phones) reorders.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi, student } from '../../fixtures/academics'
import { PHONE, expectNoHorizontalOverflow } from '../../fixtures/sheet'

const ROSTER = [
  student({ studentId: 'stu-aarav', fullName: 'Aarav Sharma', studentNumber: '001' }),
  student({ studentId: 'stu-bhavna', fullName: 'Bhavna Poudel', studentNumber: '002' }),
  student({ studentId: 'stu-chandra', fullName: 'Chandra Thapa', studentNumber: '003' }),
]

test.describe('Students list — phone cards', () => {
  test.use({ viewport: PHONE })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockAcademicsApi(page, { students: ROSTER })
  })

  test('renders cards, selects all, sorts, and opens a student @smoke', async ({ page }) => {
    await page.goto('/academics/students')
    const list = page.locator('[data-card-list]')
    await expect(list).toBeVisible()
    await expect(page.locator('table')).toHaveCount(0)
    const cards = list.locator('[data-card]')
    await expect(cards).toHaveCount(3)
    await expectNoHorizontalOverflow(page)

    // Default sort is by name ascending.
    await expect(cards.first()).toContainText('Aarav Sharma')

    // Sort menu → Name, descending.
    await page.getByRole('button', { name: /^Sort/ }).click()
    await page.getByRole('menuitem', { name: /Descending$/ }).first().click()
    await expect(cards.first()).toContainText('Chandra Thapa')

    // Select all → every card is selected and the selection toolbar shows.
    await page.getByRole('checkbox', { name: 'Select all rows' }).check()
    await expect(page.getByRole('checkbox', { name: 'Select row' })).toHaveCount(3)
    for (const box of await page.getByRole('checkbox', { name: 'Select row' }).all()) {
      await expect(box).toBeChecked()
    }
    await expect(page.getByRole('toolbar', { name: 'Selection actions' })).toBeVisible()
    await page.getByRole('checkbox', { name: 'Select all rows' }).uncheck()

    // Tapping a card opens the student's quick profile.
    await cards.filter({ hasText: 'Bhavna Poudel' }).click()
    await expect(page.getByRole('dialog').filter({ hasText: 'Bhavna Poudel' })).toBeVisible()
  })
})
