// Audit trail (FIN-4.9). The invoice page lists the server's audit rows for
// that invoice, by the actor's name and school role, never the raw user id.

import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi, payment, paymentShapes } from '../../fixtures/finance'

const ACTOR = '3f2504e0-4f89-41d3-9a0c-0305e82c3301'
const ISSUED = invoice({ id: 'inv-41', invoiceNumber: 'INV-2082-0041', status: 'issued' })

test.describe('Invoice audit trail (Accountant)', () => {
  test.use({ role: 'Accountant' })

  test('lists each audit row by name and role @smoke', async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page, {
      invoices: [ISSUED],
      displayNames: { [ACTOR]: 'Sita Sharma' },
      auditItems: [
        {
          id: 'au-1',
          action: 'invoice.issued',
          subjectType: 'INVOICE',
          subjectId: 'inv-41',
          schoolId: 'x',
          actorId: ACTOR,
          actorSchoolRole: 'Accountant',
          occurredAt: '2026-06-01T10:00:00.000Z',
        },
      ],
    })
    await page.goto('/finance/invoices/inv-41')
    await page.getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Audit trail' }).click()
    const card = page.getByRole('region', { name: 'Audit trail' })
    await expect(card.getByTestId('audit-row')).toHaveCount(1)
    await expect(card).toContainText('Invoice issued')
    await expect(card).toContainText('by Sita Sharma (Accountant)')
    await expect(card).not.toContainText(ACTOR)
  })
})

// Design 2.0.2's receipt has no history section: it says the payment is void and names who it paid for.
test.describe('Voided family receipt (Accountant)', () => {
  test.use({ role: 'Accountant' })

  test('says it no longer counts and names each student', async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page, { payments: [{ ...paymentShapes().family, status: 'cancelled' }] })
    await page.goto('/finance/payments/pay-family/receipt')
    await expect(page.getByText(/It no longer counts\.$/)).toBeVisible()
    const paid = page.getByRole('region', { name: 'What it paid' })
    await expect(paid.getByRole('link', { name: /Aarav Sharma/ })).toBeVisible()
    await expect(paid.getByRole('link', { name: /Sita Sharma/ })).toBeVisible()
  })
})
