// Audit trail (FIN-4.9). The invoice page lists the server's audit rows for
// that invoice, by the actor's name and school role, never the raw user id.

import { test, expect } from '../../fixtures/test'
import { invoice, mockFinanceApi, payment } from '../../fixtures/finance'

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
    const card = page.getByRole('region', { name: 'Audit trail' })
    await expect(card.getByTestId('audit-row')).toHaveCount(1)
    await expect(card).toContainText('Invoice issued')
    await expect(card).toContainText('by Sita Sharma (Accountant)')
    await expect(card).not.toContainText(ACTOR)
  })
})

test.describe('Voided payment audit trail (Accountant)', () => {
  test.use({ role: 'Accountant' })

  test('a voided family payment shows one row with each student by name', async ({ page }) => {
    test.setTimeout(60_000)
    await mockFinanceApi(page, {
      displayNames: { [ACTOR]: 'Sita Sharma' },
      auditItems: [
        {
          id: 'au-9',
          action: 'payment.voided',
          subjectType: 'PAYMENT',
          subjectId: 'pay-v',
          schoolId: 'x',
          actorId: ACTOR,
          actorSchoolRole: 'Principal',
          reason: 'Recorded twice',
          amount: 8000,
          occurredAt: '2026-06-02T10:00:00.000Z',
          after: { shares: [{ studentId: 'stu-aarav', amount: 5000 }, { studentId: 'stu-bhavna', amount: 3000 }] },
        },
      ],
    })
    await page.route('**/api/finance/payments/pay-v', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(payment({ id: 'pay-v', status: 'cancelled', amount: 8000, invoiceId: null, metadata: { voidReason: 'Recorded twice' } })),
      }),
    )
    await page.route('**/api/finance/schools/*/student-accounts?**', (route) => {
      const id = new URL(route.request().url()).searchParams.get('studentId')
      const name = id === 'stu-aarav' ? 'Aarav Sharma' : 'Bhavna Poudel'
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ id: `acct-${id}`, studentId: id, studentName: name }], hasMore: false }) })
    })
    await page.goto('/finance/payments/pay-v/receipt')
    const card = page.getByRole('region', { name: 'Audit trail' })
    await expect(card.getByTestId('audit-row')).toHaveCount(1)
    await expect(card).toContainText('Payment voided')
    await expect(card).toContainText('Recorded twice')
    await expect(card.getByTestId('audit-share')).toHaveCount(2)
    await expect(card).toContainText('Aarav Sharma')
    await expect(card).toContainText('Bhavna Poudel')
  })
})
