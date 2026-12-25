/**
 * The parent's fee totals count what the school charges: a credit lowers it,
 * and a cancelled or draft invoice is not charged at all.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { billedChargeOf, isBilled, type Invoice } from '@edforge/types'
import { FeeStatStrip } from '../FeeStatStrip'
import { YearProgressTrack } from '../YearProgressTrack'
import { CategoryBreakdown } from '../CategoryBreakdown'
import { InvoiceLedger } from '../InvoiceLedger'
import { PaymentSummary } from '../../../../components/payments/PaymentSummary'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))

const invoice = (id: string, over: Partial<Invoice>): Invoice =>
  ({ id, status: 'issued', grandTotal: 4500, amountPaid: 0, dueDate: '2099-01-01', ...over }) as Invoice

const invoices = [
  invoice('credited', { status: 'paid', amountCredited: 450, amountPaid: 4050, billingPeriod: 'Jan' }),
  invoice('cancelled', { status: 'cancelled', dueDate: '2000-01-01', billingPeriod: 'Feb' }),
  invoice('draft', { status: 'draft', billingPeriod: 'Mar' }),
]

vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({}) }))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ format: String }) }))

const figure = (label: string) => screen.getByText(label).nextElementSibling?.textContent

afterEach(cleanup)

describe('parent fee totals', () => {
  it('counts a credited, paid invoice as fully paid and leaves out cancelled and draft ones', () => {
    render(<FeeStatStrip invoices={invoices} formatCurrency={String} />)
    expect(figure('stats.invoicesPaid')).toBe('1 / 1')
    expect(figure('stats.yearProgress')).toBe('100%')
  })

  it('totals the year net of the credit, with no step for a cancelled or draft invoice', () => {
    render(<YearProgressTrack invoices={invoices} formatCurrency={String} />)
    expect(screen.getByText('4050 total')).toBeInTheDocument()
    expect(screen.getByText('Jan')).toBeInTheDocument()
    expect(screen.queryByText('Feb')).not.toBeInTheDocument()
    expect(screen.queryByText('Mar')).not.toBeInTheDocument()
  })
})

describe('what each bill state charges', () => {
  it.each([
    ['draft', 0, 0, false],
    ['issued', 0, 90, true],
    ['partially_paid', 40, 90, true],
    ['paid', 90, 90, true],
    ['overdue', 0, 90, true],
    ['cancelled', 0, 0, false],
    ['written_off', 40, 40, true],
    ['written_off', 0, 0, false],
  ] as const)('%s with %i paid charges %i', (status, amountPaid, charge, billed) => {
    const bill = { status, amountPaid, grandTotal: 100, amountCredited: 10 }
    expect(billedChargeOf(bill)).toBe(charge)
    expect(isBilled(bill)).toBe(billed)
  })
})

describe('written-off bills on the parent page', () => {
  const written = [
    invoice('paid', { status: 'paid', grandTotal: 100, amountPaid: 100, billingPeriod: 'Jan' }),
    invoice('part', { status: 'written_off', grandTotal: 100, amountPaid: 40, dueDate: '2000-01-01', billingPeriod: 'Feb' }),
    invoice('none', { status: 'written_off', grandTotal: 100, dueDate: '2000-01-01', billingPeriod: 'Mar' }),
  ]

  it('counts neither as paid nor as waiting to be paid, like the Paid tab', () => {
    render(<FeeStatStrip invoices={written} formatCurrency={String} />)
    expect(figure('stats.invoicesPaid')).toBe('1 / 1')
    expect(figure('stats.yearProgress')).toBe('100%')
  })

  it('draws no step for one with nothing paid and never calls one overdue', () => {
    const { container } = render(<YearProgressTrack invoices={written} formatCurrency={String} />)
    expect(screen.getByText('140 total')).toBeInTheDocument()
    expect(screen.queryByText('Mar')).not.toBeInTheDocument()
    expect(container.querySelector('.lucide-triangle-alert, .lucide-alert-triangle')).toBeNull()
    // Jan was paid; Feb was written off, so it carries no paid tick.
    expect(container.querySelectorAll('.lucide-check')).toHaveLength(1)
  })
})

describe('parent fee categories', () => {
  it('leaves out bills that charge nothing', () => {
    const line = (description: string) => [{ description, amount: 100, quantity: 1 }] as Invoice['lineItems']
    render(
      <CategoryBreakdown
        formatCurrency={String}
        invoices={[
          invoice('a', { lineItems: line('Tuition') }),
          invoice('b', { status: 'cancelled', lineItems: line('Trip') }),
          invoice('c', { status: 'draft', lineItems: line('Lab') }),
          invoice('d', { status: 'written_off', lineItems: line('Bus') }),
        ]}
      />,
    )
    expect(screen.getByText('Tuition')).toBeInTheDocument()
    for (const name of ['Trip', 'Lab', 'Bus']) expect(screen.queryByText(name)).not.toBeInTheDocument()
  })
})

const line = (description: string, total: number) => ({ id: description, description, amount: total, quantity: 1, total })

const family = [
  invoice('sep', { status: 'paid', invoiceNumber: 'INV-1', amountCredited: 450, amountPaid: 4050, lineItems: [line('Tuition', 3000), line('Transport', 1500)] }),
  invoice('oct', { status: 'issued', invoiceNumber: 'INV-2', amountCredited: 500, lineItems: [line('Tuition', 3000), line('Transport', 1500)] }),
  invoice('nov', { status: 'written_off', invoiceNumber: 'INV-3', amountPaid: 1000, dueDate: '2000-01-01', lineItems: [line('Tuition', 4500)] }),
  invoice('dec', { status: 'cancelled', invoiceNumber: 'INV-4', dueDate: '2000-01-01', lineItems: [line('Tuition', 4500)] }),
  invoice('jan', { status: 'draft', invoiceNumber: 'INV-5', lineItems: [line('Tuition', 4500)] }),
] as Invoice[]

const cents = (n: number) => Math.round(n * 100)
const row = (number: string) => screen.getByText(number).closest('button')!
const amounts = () =>
  ['INV-1', 'INV-2', 'INV-3', 'INV-4'].map((n) => Number(row(n).querySelector('.tabular-nums')!.textContent))

describe('the bill list and the category card add up to the year total', () => {
  const total = 9050

  it('shows each bill at what it charges, and no draft', () => {
    render(<InvoiceLedger invoices={family} formatCurrency={String} onSelectInvoice={vi.fn()} />)
    expect(amounts()).toEqual([4050, 4000, 1000, 0])
    expect(amounts().reduce((a, b) => a + b, 0)).toBe(total)
    expect(screen.queryByText('INV-5')).not.toBeInTheDocument()
  })

  it('shares each charge across its categories to the cent', () => {
    const shown: number[] = []
    render(<CategoryBreakdown invoices={family} formatCurrency={(n) => (shown.push(n), String(n))} />)
    expect(shown.reduce((a, b) => a + cents(b), 0)).toBe(cents(total))
  })

  it('keeps the sum exact when a share does not divide evenly', () => {
    const shown: number[] = []
    const odd = invoice('odd', { grandTotal: 100, lineItems: [line('A', 1), line('B', 1), line('C', 1)] as Invoice['lineItems'] })
    render(<CategoryBreakdown invoices={[odd]} formatCurrency={(n) => (shown.push(n), String(n))} />)
    expect(shown.reduce((a, b) => a + cents(b), 0)).toBe(10000)
  })
})

describe('how the list words each bill state', () => {
  it.each([
    ['issued', '2099-01-01', 'Outstanding'],
    ['issued', '2000-01-01', 'Overdue'],
    ['overdue', '2000-01-01', 'Overdue'],
    ['partially_paid', '2099-01-01', 'Partial'],
    ['paid', '2000-01-01', 'Paid'],
    ['cancelled', '2000-01-01', 'status.cancelled'],
    ['written_off', '2000-01-01', 'status.written_off'],
  ] as const)('%s due %s reads %s', (status, dueDate, word) => {
    render(<InvoiceLedger invoices={[invoice('one', { status, dueDate, invoiceNumber: 'INV-9' })]} formatCurrency={String} onSelectInvoice={vi.fn()} />)
    expect(row('INV-9')).toHaveTextContent(word)
  })
})

describe('an opened bill that is no longer owed', () => {
  it.each(['cancelled', 'written_off'] as const)('%s shows nothing due', (status) => {
    render(<PaymentSummary invoice={invoice('one', { status, grandTotal: 100, amountDue: 100, subtotal: 100 })} compact />)
    expect(screen.getByText('0')).toBeInTheDocument()
    expect(screen.queryByText('100')).not.toBeInTheDocument()
  })
})
