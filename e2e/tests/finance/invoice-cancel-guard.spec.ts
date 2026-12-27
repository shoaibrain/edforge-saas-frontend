// Cancel guard (FIN-2.23, D-2). An invoice that holds payments cannot be
// cancelled from the list or from its page. The list offers Cancel invoice
// (in the row's quick look) only on an unpaid invoice, which asks for a
// reason; on its page a part-paid invoice's dialog names what it holds, asks
// for no reason and keeps Cancel Invoice disabled.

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
    await page.goto('/finance/accounts?view=bills&preset=all')

    const quick = page.getByRole('complementary', { name: 'Invoice quick look' })
    await page.getByRole('row').filter({ hasText: 'INV-2082-0007' }).click()
    await expect(quick).toContainText('INV-2082-0007')
    await expect(quick.getByRole('button', { name: /Open the whole invoice/ })).toBeVisible()
    await expect(quick.getByRole('button', { name: 'Cancel invoice' })).toHaveCount(0)

    await quick.getByRole('button', { name: /close/i }).click()
    await page.getByRole('row').filter({ hasText: 'INV-2082-0008' }).click()
    await expect(quick).toContainText('INV-2082-0008')
    await quick.getByRole('button', { name: 'Cancel invoice' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('alert')).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: 'Cancel Invoice' })).toBeDisabled()
    await dialog.getByRole('textbox').fill('Billed in error')
    await expect(dialog.getByRole('button', { name: 'Cancel Invoice' })).toBeEnabled()
  })

  test('on its page, a part-paid invoice is refused: what it holds, no reason, Cancel Invoice disabled', async ({ page }) => {
    await page.goto('/finance/invoices/inv-7')
    await expect(page.getByRole('heading', { level: 1, name: 'INV-2082-0007' })).toBeVisible()

    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Cancel Invoice' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('alert')).toContainText('cannot be cancelled')
    await expect(dialog.getByRole('textbox')).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: 'Cancel Invoice' })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Keep Invoice' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})
