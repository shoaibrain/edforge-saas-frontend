import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { Invoice } from '@edforge/types'
import { InvoiceLineItemsCard } from '../InvoiceLineItemsCard'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2027-02-10' }))

afterEach(cleanup)

const invoice = {
  status: 'issued',
  amountDue: 90,
  grandTotal: 90,
  subtotal: 100,
  lineItems: [{ id: 'l1', description: 'Tuition', quantity: 1, amount: 100, discount: 10, taxAmount: 0, total: 90 }],
} as unknown as Invoice

describe('line items on a phone', () => {
  it('drops the amount, tax and discount columns and says the discount under the description', () => {
    render(<InvoiceLineItemsCard invoice={invoice} format={(n) => `$${n}`} />)
    for (const name of ['lineItems.amount', 'lineItems.tax', 'lineItems.discount']) {
      expect(screen.getByRole('columnheader', { name }).className).toContain('phone:hidden')
    }
    const note = screen.getByText('lineItems.discount − $10', { selector: 'td span' })
    expect(note.className).toContain('phone:block')
  })
})
