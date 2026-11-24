import { describe, it, expect } from 'vitest'
import type { Invoice } from '@edforge/types'
import { yearMonths } from '../../../../lib/finance'
import { buildInvoicesView, groupByStudent, invoiceSignals, sortInvoices } from '../invoice-view'

const inv = (o: Partial<Invoice> & { gradeLevel?: string }): Invoice =>
  ({
    id: o.id ?? 'i',
    invoiceNumber: o.invoiceNumber ?? `INV-${o.id}`,
    studentId: 's-1',
    studentName: 'Aashik Chaudhary',
    billingPeriod: 'Mangsir 2083',
    status: 'issued',
    grandTotal: 1000,
    amountPaid: 0,
    amountDue: 1000,
    dueDate: '2026-11-18',
    issuedDate: '2026-11-01',
    lineItems: [],
    ...o,
  }) as Invoice

const months = yearMonths('2026-04-14', 'bs')
const today = '2026-11-20'
const base = { months, view: 'due' as const, calendar: 'bs' as const, schoolToday: today }

const year = [
  inv({ id: 'late', dueDate: '2026-11-18', gradeLevel: '2' }),
  inv({ id: 'part', status: 'partially_paid', amountPaid: 3000, amountDue: 5000, grandTotal: 8000, dueDate: '2026-12-01', gradeLevel: '8' }),
  inv({ id: 'draft', status: 'draft', dueDate: '2026-12-01', gradeLevel: '8' }),
  inv({ id: 'paid', status: 'paid', amountPaid: 900, amountDue: 0, grandTotal: 900, dueDate: '2026-11-18' }),
  inv({ id: 'gone', status: 'cancelled', dueDate: '2026-11-18' }),
  inv({ id: 'ashwin', dueDate: '2026-10-05', amountDue: 20000, grandTotal: 20000, studentId: 's-2', studentName: 'Aarohi Jaiswal' }),
]

describe('buildInvoicesView', () => {
  const signals = invoiceSignals(year)

  it('scopes rows, chips and the band to the picked month, cancelled left out', () => {
    const v = buildInvoicesView({ ...base, invoices: year, search: { month: '2083-08' }, signals })
    expect(v.picked?.key).toBe('2083-08')
    expect(v.rows.map((r) => r.id).sort()).toEqual(['draft', 'late', 'paid', 'part'])
    expect(v.chips).toEqual({ all: 4, draft: 1, open: 2, paid: 1, written_off: 0 })
    expect(v.picked?.figures.billedCount).toBe(3)
    expect(v.picked?.figures.draftCount).toBe(1)
  })

  it('counts late across the whole school, whatever month is picked', () => {
    const v = buildInvoicesView({ ...base, invoices: year, search: { month: '2083-08' }, signals })
    expect(v.late.count).toBe(2)
    expect(v.late.owed).toBe(21000)
    expect(v.lateCount).toBe(1)
  })

  it('a search finds an invoice in any month of the year, not just the picked one', () => {
    const v = buildInvoicesView({ ...base, invoices: year, search: { month: '2083-08', q: 'INV-ashwin' }, signals })
    expect(v.searching).toBe(true)
    expect(v.rows.map((r) => r.id)).toEqual(['ashwin'])
    expect(v.picked?.key).toBe('2083-08')
    expect(buildInvoicesView({ ...base, invoices: year, search: { month: '2083-08', q: '  ' }, signals }).searching).toBe(false)
  })

  it('applies chip, late, grade and search filters', () => {
    expect(buildInvoicesView({ ...base, invoices: year, search: { month: 'all', chip: 'open' }, signals }).rows.map((r) => r.id).sort()).toEqual(['ashwin', 'late', 'part'])
    expect(buildInvoicesView({ ...base, invoices: year, search: { month: 'all', late: true }, signals }).rows.map((r) => r.id).sort()).toEqual(['ashwin', 'late'])
    expect(buildInvoicesView({ ...base, invoices: year, search: { month: 'all', grade: '8' }, signals }).rows.map((r) => r.id).sort()).toEqual(['draft', 'part'])
    expect(buildInvoicesView({ ...base, invoices: year, search: { month: 'all', q: 'aarohi' }, signals }).rows.map((r) => r.id)).toEqual(['ashwin'])
  })

  it('keeps the legacy ?status= link working', () => {
    expect(buildInvoicesView({ ...base, invoices: year, search: { month: 'all', status: 'draft' }, signals }).rows.map((r) => r.id)).toEqual(['draft'])
  })

  it('filters by the to-do flags', () => {
    const dupes = [inv({ id: 'a', lineItems: [{ feeStructureId: 'adm' } as never] }), inv({ id: 'b', lineItems: [{ feeStructureId: 'adm' } as never] }), inv({ id: 'c', studentName: 'CP4 probe student' })]
    const s = invoiceSignals(dupes)
    expect(buildInvoicesView({ ...base, invoices: dupes, search: { month: 'all', flag: 'same_fee' }, signals: s }).rows.map((r) => r.id).sort()).toEqual(['a', 'b'])
    expect(buildInvoicesView({ ...base, invoices: dupes, search: { month: 'all', flag: 'test' }, signals: s }).rows.map((r) => r.id)).toEqual(['c'])
  })
})

describe('sort and group', () => {
  it('puts the most days late first by default', () => {
    expect(sortInvoices(year.filter((i) => i.status !== 'cancelled'), 'late', today).map((r) => r.id).slice(0, 2)).toEqual(['ashwin', 'late'])
    expect(sortInvoices(year, 'owed', today)[0]?.id).toBe('ashwin')
  })
  it('groups by student, most owed first', () => {
    const g = groupByStudent(year.filter((i) => i.status !== 'cancelled'))
    expect(g.map((x) => x.studentName)).toEqual(['Aarohi Jaiswal', 'Aashik Chaudhary'])
    expect(g[1]?.owed).toBe(6000)
  })
})
