// spec: docs/responsiveness-sprint-plan.md (P2b — finance dialogs on the shared Modal)
// seed: e2e/tests/seed.spec.ts
//
// Finance dialogs built on the shared @edforge/ui Modal are bottom sheets on
// a phone: the footer stays in view, nothing scrolls sideways, Esc closes.
// Driven through the invoice list's Cancel invoice dialog (main's content —
// held payments, approver rule, reason limit — inside uat's Modal shell).
// (This spec used to drive the Generate Invoice dialog; main replaced that
// dialog with the /invoices/generate page.)

import { test, expect } from '../../fixtures/test'
import { mockFinanceApi } from '../../fixtures/finance'
import { PHONE, waitForSheetSettled, expectNoHorizontalOverflow } from '../../fixtures/sheet'

test.describe('Finance dialogs — phone sheet', () => {
  test.use({ role: 'Accountant', viewport: PHONE })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('Cancel invoice is a bottom sheet with its footer in view; Esc closes it @smoke', async ({ page }) => {
    await mockFinanceApi(page)
    await page.goto('/finance/invoices')

    const card = page.locator('[data-card-list] [data-card]').filter({ hasText: 'INV-2082-0001' }).first()
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: 'Cancel', exact: true }).click()

    const dialog = page.getByRole('dialog', { name: /Cancel Invoice INV-2082-0001/ })
    await expect(dialog).toBeVisible()
    await waitForSheetSettled(page)
    await expect(page.locator('[data-sheet]')).toHaveCount(1)

    // main's content inside the sheet: the reason field and its 500-char counter.
    await expect(dialog.getByRole('textbox')).toBeVisible()
    await expect(dialog.getByText(/0\s*\/\s*500/)).toBeVisible()
    // Pinned footer stays on screen; confirm is disabled until a reason is given.
    await expect(dialog.getByRole('button', { name: 'Keep Invoice' })).toBeInViewport()
    await expect(dialog.getByRole('button', { name: /^Cancel Invoice$/ })).toBeDisabled()
    await expectNoHorizontalOverflow(page)

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })
})
