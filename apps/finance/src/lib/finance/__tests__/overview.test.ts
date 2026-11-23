import { describe, it, expect } from 'vitest'
import { comingDue, counterDay } from '../overview'

const TZ = 'Asia/Kathmandu'

describe('comingDue', () => {
  it('groups open money by due date from today on, earliest first, leaving late and settled money out', () => {
    const due = comingDue(
      [
        { id: 'a', studentId: 's1', dueDate: '2026-11-26', amountDue: 4000, status: 'issued' },
        { id: 'b', studentId: 's2', dueDate: '2026-11-26', amountDue: 2200, status: 'partially_paid' },
        { id: 'c', studentId: 's1', dueDate: '2026-12-16', amountDue: 8400, status: 'issued' },
        { id: 'd', studentId: 's3', dueDate: '2026-11-10', amountDue: 900, status: 'overdue' },
        { id: 'e', studentId: 's3', dueDate: '2026-12-01', amountDue: 0, status: 'paid' },
        { id: 'f', studentId: 's4', dueDate: '2026-12-01', amountDue: 500, status: 'draft' },
        { id: 'g', studentId: 's4', dueDate: '2027-02-01', amountDue: 500, status: 'issued' },
      ],
      '2026-11-22',
    )
    expect(due).toEqual([
      { dueDate: '2026-11-26', inDays: 4, amount: 6200, invoices: 2, students: 2 },
      { dueDate: '2026-12-16', inDays: 24, amount: 8400, invoices: 1, students: 1 },
    ])
  })
})

describe('counterDay', () => {
  const pay = (id: string, amount: number, gateway: string, paidBy: string, extra: object = {}) => ({ id, amount, gateway, status: 'completed', paidAt: '2026-11-22', createdAt: '2026-11-22T04:00:00Z', paidBy, refunds: [], ...extra })
  it('adds up the day by method and by person, refunds taken off, the cash drawer as Payments counts it', () => {
    const day = counterDay(
      [
        pay('1', 32000, 'cash', 'sita'),
        pay('2', 20000, 'cheque', 'sita'),
        pay('3', 12500, 'bank_transfer', 'ram'),
        pay('4', 4000, 'esewa', ''),
        pay('5', 9000, 'cash', 'sita', { paidAt: '2026-11-21', createdAt: '2026-11-21T04:00:00Z', refunds: [{ amount: 1500, status: 'completed', refundedAt: '2026-11-22T05:00:00Z', createdAt: '2026-11-22T05:00:00Z' }] }),
        pay('6', 7000, 'cash', 'sita', { status: 'cancelled', metadata: { voidedAt: '2026-11-22T06:00:00Z' } }),
      ],
      '2026-11-22',
      TZ,
    )
    expect(day.received).toBe(68500)
    expect(day.refunded).toBe(1500)
    expect(day.net).toBe(67000)
    expect(day.payments).toBe(4)
    expect(day.cheques).toBe(1)
    expect(day.byMethod).toEqual({ cash: 32000, bank_transfer: 12500, cheque: 20000, online: 4000 })
    expect(day.people.map((p) => [p.by, p.received - p.refunded])).toEqual([['sita', 50500], ['ram', 12500], ['online', 4000]])
    expect(day.drawer.inDrawer).toBe(30500)
  })
})
