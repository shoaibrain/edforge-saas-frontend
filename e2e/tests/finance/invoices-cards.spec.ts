// spec: docs/responsiveness-sprint-plan.md (R2 → P4 — DataTable phone card layout)
// seed: e2e/tests/seed.spec.ts
//
// The invoices list on a phone: rows render as cards with the invoice
// number as title, the student as subtitle (meta.card), the amount as the
// prominent value and the status chip beside it, and the row actions in the
// card's corner — with no table and nothing scrolling sideways.

import { test, expect } from '../../fixtures/test'
import { mockFinanceApi } from '../../fixtures/finance'
import { PHONE, expectNoHorizontalOverflow } from '../../fixtures/sheet'

test.describe('Invoices list — phone cards', () => {
  test.use({ role: 'Accountant', viewport: PHONE })

  test('invoice cards carry title, student, amount, status and actions @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page)
    await page.goto('/finance/invoices')

    const card = page.locator('[data-card-list] [data-card]').first()
    await expect(card).toBeVisible()
    await expect(page.locator('table')).toHaveCount(0)

    await expect(card).toContainText('INV-2082-0001')
    await expect(card).toContainText('Aarav Sharma')
    await expect(card).toContainText('NPR 5,000')
    await expect(card).toContainText('Issued')
    // Row actions stay reachable inside the card.
    expect(await card.getByRole('button').count()).toBeGreaterThan(0)
    await expect(page.getByRole('checkbox', { name: 'Select row' }).first()).toBeVisible()

    await expectNoHorizontalOverflow(page)
  })
})
