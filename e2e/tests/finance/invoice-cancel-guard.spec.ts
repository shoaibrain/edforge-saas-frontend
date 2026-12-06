// Cancel guard (FIN-2.23, D-2). An invoice that holds payments cannot be
// cancelled. From the list its quick look offers no Cancel at all
// (canCancelFromList); its own page still offers the action, and the dialog
// names what it holds, asks for no reason and keeps Cancel Invoice disabled.
// An unpaid one cancels from the list, with a reason.

import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi } from '../../fixtures/finance'

const PART_PAID = invoice({ id: 'inv-7', invoiceNumber: 'INV-2082-0007', status: 'overdue', amountPaid: 1500, amountDue: 3500 })
const UNPAID = invoice({ id: 'inv-8', invoiceNumber: 'INV-2082-0008', status: 'issued', amountPaid: 0, amountDue: 5000 })

test.describe('Invoice cancel guard (Accountant)', () => {
  test.use({ role: 'Accountant' })

  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page, { invoices: [PART_PAID, UNPAID] })
  })

  test('from the list, a part-paid invoice offers no cancel and an unpaid one asks for a reason @smoke', async ({ page }) => {
    await page.goto('/finance/invoices')
    const quickLook = page.getByRole('complementary', { name: 'Invoice quick look' })

    await page.getByRole('row').filter({ hasText: 'INV-2082-0007' }).click()
    await expect(quickLook).toContainText('INV-2082-0007')
    await expect(quickLook.getByRole('button', { name: 'Cancel invoice' })).toHaveCount(0)

    await page.getByRole('row').filter({ hasText: 'INV-2082-0008' }).click()
    await expect(quickLook).toContainText('INV-2082-0008')
    await quickLook.getByRole('button', { name: 'Cancel invoice' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('alert')).toHaveCount(0)
    await dialog.getByRole('textbox').fill('Billed in error')
    await expect(dialog.getByRole('button', { name: 'Cancel Invoice' })).toBeEnabled()
  })

  test('on its page, a part-paid invoice is refused with no reason asked', async ({ page }) => {
    await page.goto('/finance/invoices/inv-7')
    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Cancel Invoice' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('alert')).toContainText('cannot be cancelled')
    await expect(dialog.getByRole('textbox')).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: 'Cancel Invoice' })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Keep Invoice' }).click()
    await expect(dialog).toBeHidden()
  })
})
