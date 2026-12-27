/**
 * The parent's invoice list offers Pay only where a payment can be taken
 * online: when the page passes a handler (a gateway is enabled) and the
 * invoice is still owed.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { Invoice } from '@edforge/types'
import { InvoiceLedger } from '../InvoiceLedger'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))

const invoice = (id: string, status: Invoice['status']): Invoice =>
  ({
    id,
    invoiceNumber: id.toUpperCase(),
    status,
    grandTotal: 4100,
    amountDue: status === 'paid' ? 0 : 4100,
    dueDate: '2099-01-01',
    lineItems: [],
  }) as unknown as Invoice

const invoices = [
  invoice('inv-issued', 'issued'),
  invoice('inv-part', 'partially_paid'),
  invoice('inv-paid', 'paid'),
  invoice('inv-cancelled', 'cancelled'),
  invoice('inv-draft', 'draft'),
]

const payButtons = () => screen.queryAllByRole('button', { name: 'Pay' })

afterEach(cleanup)

describe('InvoiceLedger Pay button', () => {
  it('is offered on invoices still owed, and not on paid, cancelled or draft ones', () => {
    render(
      <InvoiceLedger
        invoices={invoices}
        formatCurrency={(n) => String(n)}
        onSelectInvoice={vi.fn()}
        onPayInvoice={vi.fn()}
      />,
    )

    expect(payButtons()).toHaveLength(2)
  })

  it('is not offered at all when the school takes no online payments', () => {
    render(
      <InvoiceLedger invoices={invoices} formatCurrency={(n) => String(n)} onSelectInvoice={vi.fn()} />,
    )

    expect(payButtons()).toHaveLength(0)
  })
})

describe('InvoiceLedger amounts', () => {
  const rows = (bill: Partial<Invoice>) =>
    render(
      <InvoiceLedger
        invoices={[{ ...invoice('inv-a', 'overdue'), grandTotal: 800, amountDue: 800, ...bill }]}
        formatCurrency={(n) => String(n)}
        onSelectInvoice={vi.fn()}
      />,
    )

  it('says what is still owed on a bill paid in part', () => {
    rows({ amountDue: 700, amountPaid: 100 })
    expect(screen.getByText('summary.balanceDue 700')).toBeInTheDocument()
  })

  it('adds nothing when the whole bill is owed, or none of it', () => {
    rows({})
    expect(screen.queryByText(/summary\.balanceDue/)).not.toBeInTheDocument()
    cleanup()
    rows({ status: 'paid', amountDue: 0 })
    expect(screen.queryByText(/summary\.balanceDue/)).not.toBeInTheDocument()
  })
})
