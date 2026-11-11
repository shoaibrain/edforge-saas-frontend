// spec: docs/responsiveness-sprint-plan.md (P2b — finance dialogs on the shared Modal)
// seed: e2e/tests/seed.spec.ts
//
// Generate Invoice and its nested AgreementActiveDialog are now the shared
// @edforge/ui Modal: bottom sheets on a phone, and properly nested — Esc
// closes only the top (conflict) dialog. Before P2b one Esc closed both.

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi } from '../../fixtures/finance'
import { PHONE, waitForSheetSettled, expectNoHorizontalOverflow } from '../../fixtures/sheet'

async function openGenerateAndHitConflict(page: Page) {
  await page.getByRole('button', { name: 'Generate Invoice', exact: true }).click()
  const generate = page.getByRole('dialog', { name: 'Generate Invoice' })
  await expect(generate).toBeAttached()
  await waitForSheetSettled(page)

  // Check the pinned footer while Generate is the top dialog: once the
  // nested conflict dialog opens, Headless UI hides the parent from the
  // accessibility tree, so its buttons are no longer queryable by role.
  await expect(generate.getByRole('button', { name: 'Cancel' })).toBeInViewport()
  await expectNoHorizontalOverflow(page)

  await generate.getByPlaceholder('Search by name or student number...').fill('aar')
  await generate.getByRole('button', { name: /Aarav Sharma/ }).click()
  await generate.getByText('Tuition Fee', { exact: true }).click()
  await generate.locator('input[type="date"]').fill('2026-08-01')
  await generate.getByRole('button', { name: 'Generate Invoice', exact: true }).click()
  return generate
}

test.describe('Finance dialogs — phone sheet', () => {
  test.use({ role: 'Accountant', viewport: PHONE })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('Generate Invoice is a bottom sheet; nested override stacks; Esc closes only the top @smoke', async ({
    page,
  }) => {
    await mockFinanceApi(page, { generateResponse: 'agreement_active' })
    await page.goto('/finance/invoices')

    const generate = await openGenerateAndHitConflict(page)

    const conflict = page.getByRole('dialog', { name: 'Override active agreement' })
    await expect(conflict).toBeAttached()
    await expect(conflict.getByRole('button', { name: 'Keep agreement' })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(conflict).toHaveCount(0)
    // The parent Generate sheet is still open.
    await expect(generate).toBeAttached()
    await expect(generate.getByRole('button', { name: 'Generate Invoice', exact: true })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(generate).toHaveCount(0)
  })
})
