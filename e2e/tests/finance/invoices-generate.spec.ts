// Bill students (one child) vs active agreements (FB-3.10). Pins:
//   - 409 AGREEMENT_ACTIVE WITHOUT existingInvoiceId opens the override dialog
//     (the optional-field regression — the dialog once required it), and the
//     override retry body carries overrideAgreement: true (Accountant,
//     billing:manage)
//   - WITH existingInvoiceId the term is already billed: the dialog links the
//     invoice and offers no override (AgreementActiveDialog, alreadyPriced)
//   - VicePrincipal (no billing:manage) sees the permission note, never the
//     override action

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, SCHOOL_ID } from '../../fixtures/finance'

async function submitSingleGenerate(page: Page) {
  // The bill picks this month of the mocked year (2025-04-14 → 2026-04-13); once
  // that year is over no period is picked and the dock stays blocked.
  await page.clock.setFixedTime(new Date('2026-01-15T06:00:00Z'))
  await page.goto('/finance/invoices/generate?studentId=stu-aarav&studentName=Aarav%20Sharma')
  await expect(page.getByRole('heading', { level: 1, name: 'Bill students' })).toBeVisible()
  // The fees due for the period start ticked once the bill has loaded
  // (useBillPage); checking it by hand raced that and could untick it.
  await expect(page.getByRole('checkbox', { name: 'Bill Tuition Fee' })).toBeChecked()
  // The dock says why it can't issue until the bill is checked; wait for it to clear.
  await expect(page.locator('#bill-blocked')).toHaveCount(0)
  await page.getByRole('button', { name: /^Issue invoice/ }).click()
}

test.describe('Invoice generate — AGREEMENT_ACTIVE override (Accountant)', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(() => {
    // Dev-mode MF remotes compile on first hit — allow for the cold start.
    test.setTimeout(60_000)
  })

  test('409 opens the override dialog; override retry posts overrideAgreement:true @smoke', async ({ page }) => {
    const captured = await mockFinanceApi(page, { generateResponse: 'agreement_active_no_existing' })
    await submitSingleGenerate(page)

    const conflict = page.getByRole('dialog', { name: 'Override active agreement' })
    await expect(conflict).toBeVisible()
    await expect(conflict.getByRole('link', { name: 'View existing invoice' })).toHaveCount(0)

    await conflict.getByRole('textbox').fill('Agreement ended last month')
    await conflict.getByRole('button', { name: 'Override & generate' }).click()
    await expect(page.getByText('1 invoice issued')).toBeVisible()

    const generates = captured.writes.filter(
      (w) => w.method === 'POST' && new URL(w.url).pathname.endsWith(`/finance/schools/${SCHOOL_ID}/invoices`),
    )
    expect(generates).toHaveLength(2)
    const first = generates[0].body as Record<string, unknown>
    const retry = generates[1].body as Record<string, unknown>
    expect(first.overrideAgreement).toBeUndefined()
    expect(retry.overrideAgreement).toBe(true)
    // The retry re-sends the same generate payload, not a mutated one.
    expect(retry.studentId).toBe(first.studentId)
    expect(retry.feeStructureIds).toEqual(first.feeStructureIds)
  })

  test('409 WITH existingInvoiceId says the term is already billed and offers no override', async ({ page }) => {
    const captured = await mockFinanceApi(page, { generateResponse: 'agreement_active' })
    await submitSingleGenerate(page)

    const billed = page.getByRole('dialog', { name: 'This term is already billed' })
    await expect(billed).toBeVisible()
    await expect(billed.getByRole('link', { name: 'View existing invoice' })).toHaveAttribute('href', /\/finance\/invoices\/inv-1$/)
    await expect(billed.getByRole('button', { name: 'Override & generate' })).toHaveCount(0)
    await expect(billed.getByRole('button', { name: 'Keep agreement' })).toBeVisible()
    const generates = captured.writes.filter((w) => w.method === 'POST' && new URL(w.url).pathname.endsWith('/invoices'))
    expect(generates).toHaveLength(1)
  })
})

test.describe('Invoice generate — override is gated to billing:manage', () => {
  test.use({ role: 'VicePrincipal' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('VicePrincipal sees the permission note and no override action', async ({ page }) => {
    await mockFinanceApi(page, { generateResponse: 'agreement_active_no_existing' })
    await submitSingleGenerate(page)

    const conflict = page.getByRole('dialog', { name: 'Override active agreement' })
    await expect(conflict).toBeVisible()
    await expect(
      conflict.getByText('You need billing manage permission to override an active agreement.'),
    ).toBeVisible()
    await expect(conflict.getByRole('button', { name: 'Override & generate' })).toHaveCount(0)
    // Escape hatch stays available.
    await expect(conflict.getByRole('button', { name: 'Keep agreement' })).toBeVisible()
  })
})
