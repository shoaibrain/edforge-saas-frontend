/** The invoice's hero in the display face and its paper, as the guardian received it. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import type { Invoice, Payment } from '@edforge/types'
import en from '@edforge/i18n/locales/en/payments.json'

vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ calendarSystem: 'bikram_sambat', timezone: 'Asia/Kathmandu' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-12-16' }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const text = parent[leaf] as unknown
    return typeof text === 'string' ? text.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(options[n])) : key
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

import { InvoiceHero, InvoicePaper } from '../InvoiceRecord'

const W = en.invoiceDetail.record
const money = (n: number) => `NPR ${n.toLocaleString('en-IN')}`
const invoice = (o: Partial<Invoice> = {}) =>
  ({
    id: 'inv-533', invoiceNumber: 'INV-2083-0533', studentName: 'Aarav Sharma', schoolName: 'Saraswati Secondary School', status: 'partially_paid',
    grandTotal: 6300, amountDue: 4300, amountPaid: 2000, dueDate: '2026-12-31', issuedDate: '2026-12-16',
    lineItems: [{ id: 'l1', description: 'Poush tuition', total: 3500 }, { id: 'l2', description: 'Poush transport, Route 3', total: 2800 }],
    ...o,
  }) as Invoice
afterEach(cleanup)

describe('an invoice record', () => {
  it('what is left at hero size in the display face, of the whole', () => {
    render(<InvoiceHero invoice={invoice()} money={money} />)
    const hero = screen.getByRole('region', { name: W.region })
    expect(within(hero).getByText('Left to pay of NPR 6,300')).toBeTruthy()
    expect(hero.querySelector('p.figure-hero')?.textContent).toBe('NPR4,300')
  })

  it('paid: the whole, said paid in full', () => {
    render(<InvoiceHero invoice={invoice({ status: 'paid', amountDue: 0 })} money={money} />)
    expect(screen.getByText('Paid in full, NPR 6,300')).toBeTruthy()
  })

  it('the paper: lines, payments taken off, what is left, stamped when paid or void', () => {
    const pay = { id: 'p1', status: 'completed', amount: 2000, receiptNumber: 'R-1172', paidAt: '2026-12-17T04:00:00Z' } as Payment
    const { rerender } = render(<InvoicePaper invoice={invoice()} payments={[pay]} money={money} />)
    const paper = screen.getByRole('region', { name: W.paper })
    expect(within(paper).getByText('Poush tuition')).toBeTruthy()
    expect(within(paper).getByText(/R-1172/)).toBeTruthy()
    expect(within(paper).getByText('−NPR 2,000')).toBeTruthy()
    expect(within(paper).getByText(W.toPay)).toBeTruthy()
    rerender(<InvoicePaper invoice={invoice({ status: 'cancelled' })} payments={[]} money={money} />)
    expect(within(screen.getByRole('region', { name: W.paper })).getByText(W.stampVoid)).toBeTruthy()
  })
})
