// Bill students (one child) vs active agreements (FB-3.10). Pins:
//   - 409 AGREEMENT_ACTIVE WITHOUT existingInvoiceId (the term is not priced
//     yet) opens the override dialog — the optional-field regression: the
//     dialog once required it — and the override retry body carries
//     overrideAgreement: true (Accountant, billing:manage)
//   - 409 WITH existingInvoiceId means the agreement already billed this term
//     (FIN-AG.0): the dialog says so, links the existing invoice and offers
//     no override, since it would bill the covered fees twice
//   - VicePrincipal (no billing:manage) sees the permission note, never the
//     override action

import type { Page } from '@playwright/test'
import { test, expect } from '../../fixtures/test'
import { mockFinanceApi, pinSchoolDay, SCHOOL_ID } from '../../fixtures/finance'
import { expectNoHorizontalOverflow } from '../../fixtures/hig'

async function submitSingleGenerate(page: Page) {
  // Bill students opens on the school's month (it can't issue until a period
  // is picked); pinned inside the year, that month is chosen for us.
  await pinSchoolDay(page)
  await page.goto('/finance/invoices/generate?studentId=stu-aarav&studentName=Aarav%20Sharma')
  await expect(page.getByRole('heading', { level: 1, name: 'Bill students' })).toBeVisible()
  // The month's due fees are ticked for us once the fees load; clicking before
  // then races that preset, so wait for it.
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
    // No existingInvoiceId on the 409 → no deep link, but the override is offered.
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

  test('409 WITH existingInvoiceId: the term is already billed — link to it, no override', async ({ page }) => {
    const captured = await mockFinanceApi(page, { generateResponse: 'agreement_active' })
    await submitSingleGenerate(page)

    const conflict = page.getByRole('dialog', { name: 'This term is already billed' })
    await expect(conflict).toBeVisible()
    await expect(conflict.getByRole('link', { name: 'View existing invoice' })).toHaveAttribute('href', /\/finance\/invoices\/inv-1$/)
    await expect(conflict.getByText('To bill fees the agreement does not cover, create a separate invoice for those fees only.')).toBeVisible()
    await expect(conflict.getByRole('button', { name: 'Override & generate' })).toHaveCount(0)
    await expect(conflict.getByRole('textbox')).toHaveCount(0)
    await conflict.getByRole('button', { name: 'Keep agreement' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // Only the first generate was sent; nothing retried with an override.
    expect(captured.writes.filter((w) => w.method === 'POST' && (w.body as Record<string, unknown> | undefined)?.overrideAgreement)).toHaveLength(0)
  })
})

test.describe('Invoice generate — override is gated to billing:manage', () => {
  test.use({ role: 'VicePrincipal' })

  test.beforeEach(() => {
    test.setTimeout(60_000)
  })

  test('VicePrincipal sees the permission note and no override action', async ({ page }) => {
    // A term not priced yet: the one case an override would be offered at all.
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

// #976 QA P1-3: at 375 px the sticky dock covered a third of the screen and its
// hint read "Pick w…"; then the twelve months squeezed into one row and the
// app dock floated over the bill bar.
test.describe('Bill students on a 375 px phone', () => {
  test.use({ role: 'Accountant', viewport: { width: 375, height: 812 } })

  test('months in two rows, no app dock over the bill bar, its hint whole @phone', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone-portrait', 'pins its own 375 × 812 viewport, so it runs once')
    test.setTimeout(60_000)
    await mockFinanceApi(page)
    await page.goto('/finance/invoices/generate')
    await expect(page.getByRole('heading', { level: 1, name: 'Bill students' })).toBeVisible()
    const dock = page.getByTestId('bill-dock')
    await expect(dock).toBeVisible()

    const month = await page.getByRole('button', { name: /^April/ }).first().boundingBox()
    expect(month?.width ?? 0, 'a month is a whole tap target, not a sliver of twelve').toBeGreaterThanOrEqual(44)
    await expect(page.getByRole('group', { name: 'Finance', exact: true })).toHaveCount(0)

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
