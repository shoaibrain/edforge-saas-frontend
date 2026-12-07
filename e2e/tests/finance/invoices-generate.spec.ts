// Bill students (one child) vs active agreements (FB-3.10). Pins:
//   - 409 AGREEMENT_ACTIVE opens the override dialog BOTH with and WITHOUT
//     existingInvoiceId (the optional-field regression — the dialog once
//     required it)
//   - the override retry body carries overrideAgreement: true (Accountant,
//     billing:manage)
//   - VicePrincipal (no billing:manage) sees the permission note, never the
//     override action

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, SCHOOL_ID } from '../../fixtures/finance'
import { expectNoHorizontalOverflow } from '../../fixtures/hig'

async function submitSingleGenerate(page: Page) {
  await page.goto('/finance/invoices/generate?studentId=stu-aarav&studentName=Aarav%20Sharma')
  await expect(page.getByRole('heading', { level: 1, name: 'Bill students' })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Bill Tuition Fee' }).check()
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
    const captured = await mockFinanceApi(page, { generateResponse: 'agreement_active' })
    await submitSingleGenerate(page)

    const conflict = page.getByRole('dialog', { name: 'Override active agreement' })
    await expect(conflict).toBeVisible()
    // Read-time 409 carries existingInvoiceId → deep link renders.
    await expect(conflict.getByRole('link', { name: 'View existing invoice' })).toBeVisible()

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

  test('409 WITHOUT existingInvoiceId still opens the dialog (link hidden, override available)', async ({ page }) => {
    await mockFinanceApi(page, { generateResponse: 'agreement_active_no_existing' })
    await submitSingleGenerate(page)

    const conflict = page.getByRole('dialog', { name: 'Override active agreement' })
    await expect(conflict).toBeVisible()
    await expect(conflict.getByRole('link', { name: 'View existing invoice' })).toHaveCount(0)
    await expect(conflict.getByRole('button', { name: 'Override & generate' })).toBeVisible()
  })
})

test.describe('Invoice generate — override is gated to billing:manage', () => {
  test.use({ role: 'VicePrincipal' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('VicePrincipal sees the permission note and no override action', async ({ page }) => {
    await mockFinanceApi(page, { generateResponse: 'agreement_active' })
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

// #976 QA P1-3: at 375 px the intro squeezed to a word a line, the sticky
// dock covered a third of the screen and its hint read "Pick w…".
test.describe('Bill students on a 375 px phone', () => {
  test.use({ role: 'Accountant', viewport: { width: 375, height: 812 } })

  test('the intro reads in lines, the dock stays compact and its hint is whole @phone', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone-portrait', 'phone held upright only')
    test.setTimeout(60_000)
    await mockFinanceApi(page)
    await page.goto('/finance/invoices/generate')
    await expect(page.getByRole('heading', { level: 1, name: 'Bill students' })).toBeVisible()
    const dock = page.getByTestId('bill-dock')
    await expect(dock).toBeVisible()

    const intro = await page.getByTestId('bill-intro').boundingBox()
    expect(intro?.width ?? 0, 'the intro keeps room for its sentence').toBeGreaterThanOrEqual(180)

    const dockBox = await dock.boundingBox()
    expect((dockBox?.height ?? 812) / 812, 'the pinned dock covers under a quarter of the screen').toBeLessThan(0.25)

    const note = page.getByTestId('bill-dock-note')
    await expect(note).toBeVisible()
    const cut = await note.evaluate((el) => el.scrollWidth > el.clientWidth || getComputedStyle(el).textOverflow === 'ellipsis')
    expect(cut, 'the hint is shown whole').toBe(false)
    await expect(page.getByTestId('bill-dock-settings')).toBeAttached()
    await expectNoHorizontalOverflow(page)
  })
})
