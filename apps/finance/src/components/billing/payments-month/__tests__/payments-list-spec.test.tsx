/**
 * The Payments ListSpec (S8-01): one declaration read as table columns on
 * tablet and desktop and as card slots on a phone, with the same words.
 */
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { cardSlots } from '@edforge/ui'
import type { Payment } from '@edforge/types'
import { paymentColumns, paymentsListSpec, timeOf } from '../payments-list-spec'

const t = (key: string, o: Record<string, unknown> = {}) => `${key}${Object.keys(o).length ? JSON.stringify(o) : ''}`
const payment = { id: 'p1', receiptNumber: 'RCP-1', amount: 1200, gateway: 'cash', status: 'completed', paidAt: '2026-06-01T04:00:00Z', createdAt: '2026-06-01T04:00:00Z', refunds: [], metadata: {} } as unknown as Payment
const spec = paymentsListSpec({
  t,
  money: (n) => `NPR ${n}`,
  timeZone: 'Asia/Kathmandu',
  who: () => 'Aarav Sharma',
  applied: () => 'INV-1',
  twinReceipt: () => null,
  phoneLine: () => 'Grade 6 · RCP-1 · Cash',
  empty: 'No payments',
})

describe('payments ListSpec', () => {
  it('declares the list once: id, row link, 400 px Quick look, the empty line', () => {
    expect(spec.id).toBe('finance.payments')
    expect(spec.rowId(payment)).toBe('p1')
    expect(spec.rowHref(payment)).toBe('/finance/payments/p1/receipt')
    expect(spec.quickLook).toEqual({ width: 400 })
    expect(spec.empty.title).toBe('No payments')
  })

  it('the table shows the five live columns; Quick look keeps the key ones', () => {
    expect(paymentColumns(spec, false).map((f) => f.id)).toEqual(['receipt', 'paidFor', 'applied', 'amount', 'status'])
    expect(paymentColumns(spec, true).map((f) => f.id)).toEqual(['receipt', 'paidFor', 'amount', 'status'])
    // Amount sorts by `largest`, aligned to the end.
    const amount = paymentColumns(spec, false).find((f) => f.id === 'amount')!
    expect(amount.column).toMatchObject({ align: 'end', sortKey: 'largest' })
  })

  it('the phone card is who paid, the F2 line and the amount', () => {
    const slots = cardSlots(spec.fields, payment)
    const { container } = render(
      <div>
        <b>{slots.title}</b>
        <i>{slots.meta}</i>
        <u>{slots.trailing}</u>
      </div>,
    )
    expect(container.querySelector('b')!.textContent).toBe('Aarav Sharma')
    expect(container.querySelector('i')!.textContent).toBe('Grade 6 · RCP-1 · Cash')
    expect(container.querySelector('u')!.textContent).toBe('NPR 1200')
  })
})

describe('clock times without the school zone', () => {
  it('shows none rather than one read in another zone', () => {
    expect(timeOf('2026-11-24T10:00:00Z', undefined)).toBe('')
    expect(timeOf('2026-11-24T10:00:00Z', 'UTC')).toBe('10:00')
  })
})
