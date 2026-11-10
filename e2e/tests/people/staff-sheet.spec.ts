// spec: docs/responsiveness-sprint-plan.md (P2b — people modals on the shared Modal)
// seed: e2e/tests/seed.spec.ts
// Remote route — requires served remotes (see overview.spec.ts header).
//
// People's modals now come from @edforge/ui (apps/people/src/components/ui
// re-exports Modal/ModalFooter), so on a phone they open as bottom sheets.
// Driven through the real BulkDeleteStaffModal.

import { test, expect } from '../../fixtures/test'
import { mockPeopleApi } from '../../fixtures/people'
import { PHONE, waitForSheetSettled, expectNoHorizontalOverflow } from '../../fixtures/sheet'

test.describe('People modals — phone sheet', () => {
  test.use({ viewport: PHONE })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockPeopleApi(page)
  })

  test('bulk delete opens as a bottom sheet; footer reachable; Esc closes @smoke', async ({
    page,
  }) => {
    await page.goto('/people/staff')
    await expect(page.getByText('Anita Gurung').first()).toBeVisible()

    await page.getByRole('checkbox', { name: 'Select all rows' }).check()
    await page
      .getByRole('toolbar', { name: 'Selection actions' })
      .getByRole('button', { name: 'Delete selected' })
      .click()

    // Name matched by prefix: the en plural keys use the legacy `_plural`
    // suffix (ignored by i18next v21+), so today the title renders
    // "staff member?" for 3. Matches either wording.
    const dialog = page.getByRole('dialog', { name: /^Delete 3 staff member/ })
    await expect(dialog).toBeAttached()
    const panel = await waitForSheetSettled(page)
    const box = (await panel.boundingBox())!
    expect(Math.round(box.width)).toBe(PHONE.width)

    await expect(dialog.getByRole('button', { name: 'Delete 3', exact: true })).toBeInViewport()
    await expectNoHorizontalOverflow(page)

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })
})
