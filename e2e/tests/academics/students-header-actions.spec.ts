// spec: docs/responsiveness-sprint-plan.md (R3 — page header action rows on phones)
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// Below 640px the pagebar keeps one row: the attention pill, a "⋯" button
// and the primary action. Secondary actions (Import IEMIS, Govt. Reports)
// live in a bottom-sheet action list.

import { test, expect } from '../../fixtures/test'
import { mockAcademicsApi } from '../../fixtures/academics'
import { PHONE, expectNoHorizontalOverflow, waitForSheetSettled } from '../../fixtures/sheet'

test.describe('Students header actions — phone', () => {
  test.use({ viewport: PHONE })

  test('primary stays inline; secondaries open from the ⋯ sheet @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await mockAcademicsApi(page)
    await page.goto('/academics/students')

    const row = page.locator('[data-page-actions="phone"]')
    await expect(row).toBeVisible()
    const enroll = row.getByRole('button', { name: /enroll/i })
    await expect(enroll).toBeVisible()
    await expect(row.getByRole('button', { name: /IEMIS/i })).toHaveCount(0)
    await expectNoHorizontalOverflow(page)

    // The whole action row fits inside the viewport.
    const box = await row.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x + box!.width).toBeLessThanOrEqual(PHONE.width)

    await row.getByRole('button', { name: 'More actions' }).click()
    const sheet = page.getByRole('dialog', { name: 'More actions' })
    await expect(sheet).toBeVisible()
    await waitForSheetSettled(page)
    await expect(sheet.getByRole('button', { name: /reports/i })).toBeVisible()

    await sheet.getByRole('button', { name: /IEMIS/i }).click()
    await expect(sheet).toBeHidden()
    await expect(page).toHaveURL(/\/students\/import\/iemis/)
  })
})
