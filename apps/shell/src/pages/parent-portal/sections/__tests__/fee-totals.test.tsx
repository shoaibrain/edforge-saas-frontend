/**
 * The parent's fee totals count what the school charges: a credit lowers it,
 * and a cancelled or draft invoice is not charged at all.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { Invoice } from '@edforge/types'
import { FeeStatStrip } from '../FeeStatStrip'
import { YearProgressTrack } from '../YearProgressTrack'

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
