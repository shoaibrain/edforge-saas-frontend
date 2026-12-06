/**
 * The invoice detail page shows what the invoice stated when it was issued.
 * The figure is the stored snapshot; nothing here reads the account.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { Invoice } from '@edforge/types'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { InvoiceBroughtForwardCard } from '../InvoiceBroughtForwardCard'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.date ? `${k}:${o.date}` : k),
    i18n: { language: 'en' },
  }),
  i18n: { t: (k: string) => k },
}))

const settings = { ...SYSTEM_DEFAULTS, calendarSystem: 'bikram_sambat', timezone: 'Asia/Kathmandu', dateFormat: 'DD/MM/YYYY' } as never
const format = (n: number) => n.toFixed(2)
const invoice = (over: Partial<Invoice> = {}): Invoice =>
  ({ id: 'inv-1', grandTotal: 4100, amountDue: 4100, amountPaid: 0, status: 'issued', ...over }) as Invoice

afterEach(cleanup)

describe('InvoiceBroughtForwardCard', () => {
  it('shows this invoice, the balance brought forward and their sum, dated', () => {
    render(
      <InvoiceBroughtForwardCard
        invoice={invoice({ balanceBroughtForward: 22550, balanceBroughtForwardAsOf: '2026-11-11T08:15:00.000Z' })}
        settings={settings}
        format={format}
      />,
    )

    // The school's calendar, not "11/11/2026" (#752 CAL-2): 08:15 UTC on 11 Nov is 25 Kartik 2083 in Kathmandu.
    expect(screen.getByText('invoiceDetail.broughtForward.titleAsOf:25 Kartik 2083')).toBeTruthy()
    expect(screen.getByText('22550.00')).toBeTruthy()
    expect(screen.getByTestId('invoice-total-due-at-issue').textContent).toBe('26650.00')
  })

  it('keeps the total as issued after a part-payment: it is history, not what is owed now', () => {
    render(
      <InvoiceBroughtForwardCard
        invoice={invoice({ balanceBroughtForward: 22550, amountPaid: 1000, amountDue: 3100, status: 'partially_paid' })}
        settings={settings}
        format={format}
      />,
    )

    expect(screen.getByTestId('invoice-total-due-at-issue').textContent).toBe('26650.00')
  })

  it.each([undefined, 0])('renders nothing when the figure is %s', (balanceBroughtForward) => {
    const { container } = render(
      <InvoiceBroughtForwardCard invoice={invoice({ balanceBroughtForward })} settings={settings} format={format} />,
    )

    expect(container.firstChild).toBeNull()
  })
})
