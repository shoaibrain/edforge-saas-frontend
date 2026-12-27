import { describe, it, expect } from 'vitest'
import type { Invoice } from '@edforge/types'
import { yearMonths } from '../../../../lib/finance'
import { buildInvoicesView, draftAges, groupByStudent, invoiceSignals, onceFeeIds, sortInvoices } from '../invoice-view'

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
  const signals = invoiceSignals(year, new Set())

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

  it('late=true keeps a part-paid invoice past its due date, which status=overdue drops', () => {
    const invoices = [inv({ id: 'part-late', status: 'partially_paid', amountPaid: 400, amountDue: 600, dueDate: '2026-10-05' })]
    const rows = (search: { late?: true; status?: 'overdue' }) =>
      buildInvoicesView({ ...base, invoices, search, signals: invoiceSignals(invoices, new Set()) }).rows.map((r) => r.id)
    expect(rows({ late: true })).toEqual(['part-late'])
    expect(rows({ status: 'overdue' })).toEqual([])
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
    const dupes = [inv({ id: 'a', lineItems: [{ feeStructureId: 'adm' } as never] }), inv({ id: 'b', issuedDate: '2026-11-05', lineItems: [{ feeStructureId: 'adm' } as never] }), inv({ id: 'c', studentName: 'CP4 probe student' })]
    const s = invoiceSignals(dupes, new Set())
    expect(buildInvoicesView({ ...base, invoices: dupes, search: { month: 'all', flag: 'same_fee' }, signals: s }).rows.map((r) => r.id)).toEqual(['b'])
    expect(buildInvoicesView({ ...base, invoices: dupes, search: { month: 'all', flag: 'test' }, signals: s }).rows.map((r) => r.id)).toEqual(['c'])
  })
})

describe('invoiceSignals: repeats by the Review repeats rule', () => {
  const adm = { feeStructureId: 'adm', description: 'Admission', total: 5000 } as never
  const tui = { feeStructureId: 'tui', description: 'Tuition', total: 900 } as never

  it('counts extra copies, each invoice once, never the copy kept', () => {
    const s = invoiceSignals([
      inv({ id: 'kept', issuedDate: '2026-11-01', lineItems: [adm, tui] }),
      inv({ id: 'x1', issuedDate: '2026-11-02', lineItems: [adm, tui] }),
      inv({ id: 'x2', issuedDate: '2026-11-03', lineItems: [tui] }),
    ], new Set())
    expect([...s.extraCopies].sort()).toEqual(['x1', 'x2'])
    expect(s.repeats.get('kept')?.sort()).toEqual(['x1', 'x2'])
    expect(s.repeats.get('x2')?.sort()).toEqual(['kept', 'x1'])
  })

  it('finds a once-a-year fee billed again in another period, and keeps the paid copy', () => {
    const s = invoiceSignals([
      inv({ id: 'first', billingPeriod: 'Baishakh 2083', issuedDate: '2026-04-20', lineItems: [adm] }),
      inv({ id: 'paid', billingPeriod: 'Mangsir 2083', issuedDate: '2026-11-01', amountPaid: 5000, lineItems: [adm] }),
    ], new Set(['adm']))
    expect([...s.extraCopies]).toEqual(['first'])
  })

  it('does not pair different students, nor cancelled or written-off invoices', () => {
    const s = invoiceSignals([
      inv({ id: 'a', lineItems: [tui] }),
      inv({ id: 'b', studentId: 's-2', lineItems: [tui] }),
      inv({ id: 'c', status: 'cancelled', lineItems: [tui] }),
      inv({ id: 'd', status: 'written_off', lineItems: [tui] }),
    ], new Set())
    expect(s.extraCopies.size).toBe(0)
    expect(s.repeats.size).toBe(0)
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

describe('draft ages', () => {
  it('counts drafts by school-calendar days since they were made, ignoring other invoices', () => {
    const drafts = [
      inv({ id: 'a', status: 'draft', createdAt: '2026-11-19T20:00:00.000Z' }),
      inv({ id: 'b', status: 'draft', createdAt: '2026-11-13T04:00:00.000Z' }),
      inv({ id: 'c', status: 'draft', createdAt: '2026-10-21T04:00:00.000Z' }),
      inv({ id: 'd', status: 'draft', createdAt: '2026-08-01T04:00:00.000Z' }),
      inv({ id: 'e', status: 'issued', createdAt: '2026-04-20T04:00:00.000Z' }),
    ]
    expect(draftAges(drafts, today, 'Asia/Kathmandu')).toEqual({ oldestDays: 111, atLeast: { 7: 3, 30: 2, 90: 1 } })
  })

  it('reads a late-evening UTC time as the next day in the school time zone', () => {
    expect(draftAges([inv({ status: 'draft', createdAt: '2026-11-19T20:00:00.000Z' })], today, 'Asia/Kathmandu').oldestDays).toBe(0)
    expect(draftAges([inv({ status: 'draft', createdAt: '2026-11-19T20:00:00.000Z' })], today, 'UTC').oldestDays).toBe(1)
  })

  it('has no oldest age without drafts', () => {
    expect(draftAges(year.filter((i) => i.status !== 'draft'), today, 'Asia/Kathmandu')).toEqual({ oldestDays: null, atLeast: { 7: 0, 30: 0, 90: 0 } })
  })
})

describe('onceFeeIds (S3-12, W2-D3): the once-a-year fees every list reads', () => {
  const fee = (id: string, frequency: string, over: Record<string, unknown> = {}) => ({ id, schoolId: 's', name: 'Admission', feeType: 'admission', frequency, amount: 5000, currency: 'NPR', isActive: true, academicYearId: 'y', academicYear: '2083', gradeLevels: ['5'], taxRate: 0, taxType: 'none', effectiveFrom: '2026-04-14', createdAt: '', updatedAt: '', ...over })

  it('keeps one-time and annual fees, every copy of each, and leaves out monthly and inactive ones', () => {
    const ids = onceFeeIds(
      [
        fee('adm', 'annual'),
        fee('adm-v2', 'annual', { versionParentId: 'adm', effectiveFrom: '2026-10-01' }),
        fee('uni', 'one_time', { name: 'Uniform', feeType: 'uniform' }),
        fee('tui', 'monthly', { name: 'Tuition', feeType: 'tuition' }),
        fee('old', 'annual', { name: 'Old', isActive: false }),
      ] as never,
      '2026-11-22',
    )
    expect([...ids].sort()).toEqual(['adm', 'adm-v2', 'uni'])
  })

  it('reads nothing from a catalog that is not loaded yet', () => {
    expect(onceFeeIds(undefined, '2026-11-22').size).toBe(0)
  })

  it('the same once-a-year fee in two periods is a repeat; a monthly fee is not', () => {
    const line = (feeStructureId: string) => [{ id: feeStructureId, feeStructureId, description: feeStructureId, amount: 1, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, total: 1 }]
    const invoices = [
      inv({ id: 'a', billingPeriod: 'Baisakh', issuedDate: '2026-04-20', amountPaid: 0, lineItems: [...line('adm'), ...line('tui')] as never }),
      inv({ id: 'b', billingPeriod: 'Kartik', issuedDate: '2026-10-20', amountPaid: 0, lineItems: [...line('adm'), ...line('tui')] as never }),
    ]
    const signals = invoiceSignals(invoices as never, onceFeeIds([fee('adm', 'annual'), fee('tui', 'monthly', { name: 'Tuition', feeType: 'tuition' })] as never, '2026-11-22'))
    expect([...signals.extraCopies]).toEqual(['b'])
    expect(invoiceSignals(invoices as never, new Set()).extraCopies.size).toBe(0)
  })
})
