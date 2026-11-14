/**
 * FIN-5.1: the timeline shows the reason recorded in the status history for a
 * cancel or write-off, with the actor by name.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { Invoice } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { InvoiceActivityTimeline } from '../InvoiceActivityTimeline'

const ACTOR = '3f2504e0-4f89-41d3-9a0c-0305e82c3301'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, v?: Record<string, unknown>) => (v?.name ? `by ${v.name}` : k),
  }),
}))

vi.mock('@edforge/finance-services', () => ({
  useUserDisplayNames: (ids: Array<string | undefined>) =>
    Object.fromEntries(ids.filter(Boolean).map((id) => [id, id === ACTOR ? 'Sita Sharma' : undefined])),
}))

const settings = {
  currency: 'NPR',
  timezone: 'Asia/Kathmandu',
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '24h',
  calendarSystem: 'gregorian',
  enableDualDateDisplay: false,
  numberFormat: 'international',
  locale: 'en-US',
  weekStartsOn: 'sunday',
} as unknown as ResolvedSettings

function invoiceWith(to: 'cancelled' | 'written_off'): Invoice {
  return {
    id: 'i-1',
    invoiceNumber: 'INV-1',
    status: to,
    totalAmount: 1000,
    amountPaid: 0,
    createdAt: '2026-06-01T04:00:00Z',
    updatedAt: '2026-06-03T04:00:00Z',
    statusHistory: [
      { from: 'draft', to: 'issued', changedAt: '2026-06-02T04:00:00Z', changedBy: ACTOR },
      { from: 'issued', to, changedAt: '2026-06-03T04:00:00Z', changedBy: ACTOR, reason: 'Billed twice' },
    ],
  } as unknown as Invoice
}

afterEach(cleanup)

describe('InvoiceActivityTimeline reason (FIN-5.1)', () => {
  it.each(['cancelled', 'written_off'] as const)('shows the %s reason and the actor name', (to) => {
    render(<InvoiceActivityTimeline invoice={invoiceWith(to)} payments={[]} settings={settings} format={(n) => `Rs ${n}`} />)
    expect(screen.getByText('Billed twice · by Sita Sharma')).toBeTruthy()
    expect(screen.queryByText(new RegExp(ACTOR))).toBeNull()
  })

  it('shows a charge adjustment with its amount, reason and actor (FIN-5.9)', () => {
    const inv = { ...invoiceWith('cancelled'), status: 'issued', statusHistory: [],
      adjustments: [{ id: 'a1', amount: 300, reason: 'Sibling discount', source: 'charge_adjustment', createdAt: '2026-06-04T04:00:00Z', createdBy: ACTOR }] } as unknown as Invoice
    render(<InvoiceActivityTimeline invoice={inv} payments={[]} settings={settings} format={(n) => `Rs ${n}`} />)
    expect(screen.getByText('invoiceDetail.timeline.adjusted.charge_adjustment')).toBeTruthy()
    expect(screen.getByText('Sibling discount · by Sita Sharma')).toBeTruthy()
  })
})
