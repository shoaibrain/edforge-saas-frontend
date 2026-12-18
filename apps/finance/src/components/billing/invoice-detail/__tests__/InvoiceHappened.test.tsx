/** "What happened" on an invoice: oldest first, a paid bill's last payment reads "Paid in full", a void says who and why. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { Invoice, Payment } from '@edforge/types'
import en from '@edforge/i18n/locales/en/payments.json'

vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ calendarSystem: 'gregorian', timezone: 'Asia/Kathmandu' }) }))
vi.mock('@edforge/finance-services', () => ({ useUserDisplayNames: () => ({ 'u-1': 'Kishor KC', 'u-2': 'Asha Thapa' }) }))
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

import { InvoiceHappened } from '../InvoiceHappened'

const money = (n: number) => `NPR ${n.toLocaleString('en-IN')}`
const invoice = (o: Partial<Invoice> = {}) =>
  ({
    id: 'inv-1', invoiceNumber: 'INV-2083-0533', status: 'partially_paid', grandTotal: 6300, amountDue: 4300, createdAt: '2026-12-16T04:00:00Z', issuedDate: '2026-12-16',
    statusHistory: [
      { from: null, to: 'draft', changedAt: '2026-12-16T04:00:00Z', changedBy: 'u-1' },
      { from: 'draft', to: 'issued', changedAt: '2026-12-16T04:10:00Z', changedBy: 'u-1' },
    ],
    ...o,
  }) as Invoice
const payment = (o: Partial<Payment> = {}) =>
  ({ id: 'p-1', invoiceId: 'inv-1', amount: 2000, status: 'completed', gateway: 'cash', receiptNumber: 'R-1172', paidAt: '2026-12-17T05:00:00Z', createdAt: '2026-12-17T05:00:00Z', ...o }) as Payment
const titles = () => screen.getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent)

afterEach(cleanup)

describe('InvoiceHappened', () => {
  it('lists what happened oldest first, with who issued it', () => {
    render(<InvoiceHappened invoice={invoice()} payments={[payment()]} money={money} />)
    expect(titles()).toEqual(['Issued', 'Part paid, NPR 2,000 by Cash'])
    expect(screen.getByText('December 16 · by Kishor KC')).toBeTruthy()
    expect(screen.getByText('December 17 · R-1172')).toBeTruthy()
  })

  it('a paid invoice: its last payment reads Paid in full, with no separate paid step', () => {
    const paid = invoice({
      status: 'paid',
      amountDue: 0,
      statusHistory: [...(invoice().statusHistory ?? []), { from: 'partially_paid', to: 'paid', changedAt: '2026-12-18T05:00:00Z' }],
    })
    render(<InvoiceHappened invoice={paid} payments={[payment(), payment({ id: 'p-2', amount: 4300, gateway: 'esewa', receiptNumber: 'R-1189', paidAt: '2026-12-18T05:00:00Z' })]} money={money} />)
    expect(titles()).toEqual(['Issued', 'Part paid, NPR 2,000 by Cash', 'Paid in full, NPR 4,300 by eSewa'])
  })

  it('a voided invoice says who voided it and why', () => {
    const voided = invoice({
      status: 'cancelled',
      statusHistory: [...(invoice().statusHistory ?? []), { from: 'issued', to: 'cancelled', changedAt: '2026-12-18T05:00:00Z', changedBy: 'u-2', reason: 'Billed twice for transport' }],
    })
    render(<InvoiceHappened invoice={voided} payments={[]} money={money} />)
    expect(titles()).toEqual(['Issued', 'Voided'])
    expect(screen.getByText('December 18 · by Asha Thapa · “Billed twice for transport”')).toBeTruthy()
  })
})
