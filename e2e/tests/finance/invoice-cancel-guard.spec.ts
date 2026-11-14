// Cancel guard (FIN-2.23, D-2). An invoice that holds payments cannot be
// cancelled from the list or from its page: the dialog names what it holds,
// asks for no reason and keeps Cancel Invoice disabled. An unpaid one cancels.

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

  test('from the list, a part-paid invoice is refused and an unpaid one asks for a reason @smoke', async ({ page }) => {
    await page.goto('/finance/invoices')

    const partPaidRow = page.getByRole('row').filter({ hasText: 'INV-2082-0007' })
    await partPaidRow.getByRole('button', { name: 'Cancel', exact: true }).click()
    let dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('alert')).toContainText('cannot be cancelled')
    await expect(dialog.getByRole('textbox')).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: 'Cancel Invoice' })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Keep Invoice' }).click()

    const unpaidRow = page.getByRole('row').filter({ hasText: 'INV-2082-0008' })
    await unpaidRow.getByRole('button', { name: 'Cancel', exact: true }).click()
    dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('alert')).toHaveCount(0)
    await dialog.getByRole('textbox').fill('Billed in error')
    await expect(dialog.getByRole('button', { name: 'Cancel Invoice' })).toBeEnabled()
  })
})
