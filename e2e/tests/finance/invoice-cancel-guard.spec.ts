// Cancel guard (FIN-2.23, D-2). An invoice that holds payments cannot be
// cancelled from the list or from its page. On the list (F-4a) the quick look
// of someone who may reverse offers Void bill only on an unpaid invoice, which
// asks for a reason; on its page a part-paid invoice's dialog names what it
// holds, asks for no reason and keeps Cancel Invoice disabled.

import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi } from '../../fixtures/finance'

const PART_PAID = invoice({ id: 'inv-7', invoiceNumber: 'INV-2082-0007', status: 'overdue', amountPaid: 1500, amountDue: 3500 })
const UNPAID = invoice({ id: 'inv-8', invoiceNumber: 'INV-2082-0008', status: 'issued', amountPaid: 0, amountDue: 5000 })

test.describe('Invoice cancel guard from the list (Principal)', () => {
  test.use({ role: 'Principal' })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page, { invoices: [PART_PAID, UNPAID] })
  })

  test('a part-paid invoice offers no void and an unpaid one asks for a reason @smoke', async ({ page }) => {
    await page.goto('/finance/invoices')
    // A leader opens on 60+ days late; both bills are under All.
    await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: /^All( \d+)?$/ }).click()

    const quick = page.getByRole('complementary', { name: "Aarav Sharma's bill" })
    await page.getByRole('row').filter({ hasText: '3,500' }).click()
    await expect(quick).toContainText('INV-2082-0007')
    await expect(quick.getByRole('link', { name: 'Open the invoice' }).or(quick.getByRole('button', { name: 'Open the invoice' }))).toBeVisible()
    await expect(quick.getByRole('button', { name: 'Void bill' })).toHaveCount(0)

    await page.getByRole('row').filter({ hasText: '5,000' }).click()
    await expect(quick).toContainText('INV-2082-0008')
    await quick.getByRole('button', { name: 'Void bill' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('alert')).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: 'Cancel Invoice' })).toBeDisabled()
    await dialog.getByRole('textbox').fill('Billed in error')
    await expect(dialog.getByRole('button', { name: 'Cancel Invoice' })).toBeEnabled()
  })
})

test.describe('Invoice cancel guard (Accountant)', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page, { invoices: [PART_PAID, UNPAID] })
  })

  test('on its page, a part-paid invoice is refused: what it holds, no reason, Cancel Invoice disabled', async ({ page }) => {
    await page.goto('/finance/invoices/inv-7')
    await expect(page.getByRole('heading', { level: 1, name: 'INV-2082-0007' })).toBeVisible()

    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Cancel Invoice' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('alert')).toContainText('cannot be cancelled')
    await expect(dialog.getByRole('textbox')).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: 'Cancel Invoice' })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Keep Invoice' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})
