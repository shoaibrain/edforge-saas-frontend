import { describe, it, expect } from 'vitest'
import { planRequests, spreadOldestFirst, tender, type PaymentEntry } from '../allocate'

describe('spread oldest first', () => {
  it('pays the oldest due first, part-paying the last', () => {
    const m = spreadOldestFirst(
      [
        { key: 'new', owed: 900, dueDate: '2026-10-01', order: 'b' },
        { key: 'old', owed: 10700, dueDate: '2026-08-15', order: 'a' },
        { key: 'same-day', owed: 900, dueDate: '2026-10-01', order: 'a' },
      ],
      11000,
    )
    expect(m.get('old')).toBe(10700)
    expect(m.get('same-day')).toBe(300)
    expect(m.get('new')).toBe(0)
  })
})

describe('tender', () => {
  it('turns cash over what is owed into change, never into payment', () => {
    expect(tender(25000, 20800, 'cash')).toEqual({ applied: 20800, change: 4200, overpaid: false })
  })
  it('blocks other methods from paying more than is owed', () => {
    expect(tender(25000, 20800, 'bank_transfer')).toEqual({ applied: 20800, change: 0, overpaid: true })
    expect(tender(900, 20800, 'cheque')).toEqual({ applied: 900, change: 0, overpaid: false })
  })
})

const invoices = (n: number): PaymentEntry[] => Array.from({ length: n }, (_, i) => ({ kind: 'invoice', invoiceId: `inv-${i}`, amount: 100 }))

describe('plan requests', () => {
  it('sends one invoice alone as invoiceId', () => {
    expect(planRequests(invoices(1))).toEqual([{ invoiceId: 'inv-0', amount: 100 }])
  })
  it('sends 2–20 entries as one applications request', () => {
    const [r] = planRequests(invoices(2))
    expect(r && 'applications' in r && r.applications).toHaveLength(2)
  })
  it('counts opening balances: 20 invoices plus one balance is two requests', () => {
    const reqs = planRequests([...invoices(20), { kind: 'opening_balance', studentId: 's', amount: 50 }])
    expect(reqs).toHaveLength(2)
    expect(reqs[1]).toEqual({ amount: 50, applications: [{ targetType: 'opening_balance', studentId: 's', amount: 50 }] })
  })
  it('splits 21 invoices into 20 and a lone invoiceId', () => {
    const reqs = planRequests(invoices(21))
    expect(reqs).toHaveLength(2)
    expect(reqs[0] && 'applications' in reqs[0] && reqs[0].applications).toHaveLength(20)
    expect(reqs[1]).toEqual({ invoiceId: 'inv-20', amount: 100 })
  })
  it('drops entries with nothing paid and sends the sum applied', () => {
    const reqs = planRequests([{ kind: 'invoice', invoiceId: 'a', amount: 0 }, { kind: 'invoice', invoiceId: 'b', amount: 900.1 + 0.2 }])
    expect(reqs).toEqual([{ invoiceId: 'b', amount: 900.3 }])
  })
})
