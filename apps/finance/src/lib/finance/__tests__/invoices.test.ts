import { describe, it, expect } from 'vitest'
import { chipCounts, collectedPercent, daysPastDue, figuresByMonth, isLate, lateSummary, statusChip, type InvoiceFigures } from '../invoices'

const inv = (o: Partial<InvoiceFigures>): InvoiceFigures => ({
  id: o.id ?? 'i',
  status: 'issued',
  grandTotal: 1000,
  amountPaid: 0,
  amountDue: 1000,
  dueDate: '2026-11-18',
  issuedDate: '2026-11-01',
  ...o,
})

describe('late', () => {
  const today = '2026-11-20'
  it('counts open invoices past due with money owed', () => {
    expect(isLate(inv({}), today)).toBe(true)
    expect(isLate(inv({ status: 'partially_paid', amountPaid: 400, amountDue: 600 }), today)).toBe(true)
    expect(isLate(inv({ status: 'overdue' }), today)).toBe(true)
  })
  it('never counts drafts, paid, written off or cancelled', () => {
    for (const status of ['draft', 'paid', 'written_off', 'cancelled'] as const) expect(isLate(inv({ status }), today)).toBe(false)
  })
  it('is not late on its due date, nor with nothing owed', () => {
    expect(isLate(inv({ dueDate: today }), today)).toBe(false)
    expect(isLate(inv({ amountDue: 0 }), today)).toBe(false)
  })
  it('uses the school day, so a due date is late only after it', () => {
    expect(daysPastDue('2026-11-18', '2026-11-20')).toBe(2)
    expect(daysPastDue('2026-12-01', '2026-11-20')).toBe(-11)
  })
  it('ages what is owed', () => {
    const s = lateSummary([inv({ dueDate: '2026-11-10' }), inv({ dueDate: '2026-09-01', amountDue: 500 }), inv({ status: 'draft' })], today)
    expect(s.count).toBe(2)
    expect(s.owed).toBe(1500)
    expect(s.byAge['1-30']).toBe(1000)
    expect(s.byAge['61-90']).toBe(500)
  })
})

describe('chips', () => {
  it('group statuses so the chips add up and cancelled is in none', () => {
    expect(statusChip('overdue')).toBe('open')
    expect(statusChip('cancelled')).toBeNull()
    const c = chipCounts([inv({ status: 'draft' }), inv({}), inv({ status: 'partially_paid' }), inv({ status: 'paid' }), inv({ status: 'written_off' }), inv({ status: 'cancelled' })])
    expect(c).toEqual({ all: 5, draft: 1, open: 2, paid: 1, written_off: 1 })
  })
})

describe('months', () => {
  it('counts billed invoices by due month, drafts apart', () => {
    const { months, all } = figuresByMonth(
      [
        inv({ id: 'a', grandTotal: 900, amountPaid: 900, amountDue: 0, status: 'paid' }),
        inv({ id: 'b', grandTotal: 8000, amountPaid: 3000, amountDue: 4000, amountCredited: 1000, status: 'partially_paid' }),
        inv({ id: 'c', grandTotal: 8000, status: 'draft' }),
        inv({ id: 'd', status: 'cancelled' }),
        inv({ id: 'e', status: 'written_off' }),
      ],
      'due',
      'bs',
    )
    const mangsir = months.get('2083-08')
    expect(mangsir).toMatchObject({ billed: 8900, collected: 3900, credited: 1000, owed: 4000, billedCount: 2, draftCount: 1, draftTotal: 8000 })
    expect(all.billed).toBe(8900)
    expect(collectedPercent(mangsir!)).toBe(44)
    expect(collectedPercent({ billed: 0, collected: 0 })).toBe(0)
  })
  it('places by issue date in the issued view', () => {
    const { months } = figuresByMonth([inv({ issuedDate: '2026-10-20', dueDate: '2026-11-20' })], 'issued', 'bs')
    expect([...months.keys()]).toEqual(['2083-07'])
  })
})
