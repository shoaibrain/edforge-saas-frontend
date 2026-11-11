// spec: docs/responsiveness-sprint-plan.md (P2b — academics dialogs on the shared Modal)
// seed: e2e/tests/seed.spec.ts
//
// BulkArchiveStudentsModal (was a hand-rolled Headless Dialog) is now the
// shared @edforge/ui Modal: a bottom sheet on a phone with the actions in a
// sticky footer, and Esc restores focus to the page.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi, student } from '../../fixtures/academics'
import { PHONE, waitForSheetSettled, expectNoHorizontalOverflow } from '../../fixtures/sheet'

const ROSTER = [
  student({ studentId: 'stu-aarav', fullName: 'Aarav Sharma', studentNumber: '001' }),
  student({ studentId: 'stu-bhavna', fullName: 'Bhavna Poudel', studentNumber: '002' }),
  student({ studentId: 'stu-chandra', fullName: 'Chandra Thapa', studentNumber: '003' }),
]

test.describe('Academics dialogs — phone sheet', () => {
  test.use({ viewport: PHONE })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockAcademicsApi(page, { students: ROSTER })
  })

  test('bulk withdraw opens as a bottom sheet; actions reachable; Esc closes @smoke', async ({
    page,
  }) => {
    await page.goto('/academics/students')
    await expect(page.getByText('Aarav Sharma').first()).toBeVisible()

    const rowChecks = page.getByRole('checkbox', { name: 'Select row' })
    await rowChecks.nth(0).check()
    await rowChecks.nth(1).check()
    await page.getByRole('button', { name: 'Archive' }).click()

    const dialog = page.getByRole('dialog', { name: 'Withdraw 2 students?' })
    await expect(dialog).toBeVisible()
    const panel = await waitForSheetSettled(page)
    expect(Math.round((await panel.boundingBox())!.width)).toBe(PHONE.width)

    await expect(dialog.getByText('Bhavna Poudel')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Withdraw 2' })).toBeInViewport()
    await expectNoHorizontalOverflow(page)

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })
})
