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

afterEach(cleanup)

describe('parent fee totals', () => {
  it('counts a credited, paid invoice as fully paid and leaves out cancelled and draft ones', () => {
    render(<FeeStatStrip invoices={invoices} formatCurrency={String} />)
    // The tiles count up on screen; their labels state the final figure.
    expect(screen.getByLabelText('stats.invoicesPaid: 1 / 1')).toBeInTheDocument()
    expect(screen.getByLabelText('stats.yearProgress: 100%')).toBeInTheDocument()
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

  it('counts only what was paid, as settled', () => {
    render(<FeeStatStrip invoices={written} formatCurrency={String} />)
    expect(screen.getByLabelText('stats.invoicesPaid: 2 / 2')).toBeInTheDocument()
    expect(screen.getByLabelText('stats.yearProgress: 100%')).toBeInTheDocument()
  })

  it('draws no step for one with nothing paid and never calls one overdue', () => {
    const { container } = render(<YearProgressTrack invoices={written} formatCurrency={String} />)
    expect(screen.getByText('140 total')).toBeInTheDocument()
    expect(screen.queryByText('Mar')).not.toBeInTheDocument()
    expect(container.querySelector('.lucide-triangle-alert, .lucide-alert-triangle')).toBeNull()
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
