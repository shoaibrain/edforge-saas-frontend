/**
 * The Finance phone lists' filter groups (#762, spec §6.5): the groups each
 * list offers, OR within a group and AND across groups, the count equal to
 * the rows the list then shows, and older links read as chips.
 */
import { describe, expect, it } from 'vitest'
import { applyFilters, filterMatchers, filterSections, type FilterGroup, type FilterValue } from '@edforge/ui'
import type { Invoice, StudentAccount } from '@edforge/types'
import { accountFilters, accountGroups, byGrade, invoiceFilters, invoiceGroups, phoneMethodLabel } from '../phone-list-filters'

const t = (key: string) => key.split('.').pop() ?? key
const ids = <T,>(groups: FilterGroup<T>[]) => filterSections(groups).map((s) => [s.id, s.options.map((o) => o.value)])
const run = <T,>(rows: T[], groups: FilterGroup<T>[], value: FilterValue) => applyFilters(rows, value, filterMatchers(groups))

describe('Payment methods', () => {
  it('names a method with its short word, and a wallet recorded at the counter by its own name (FIT-6)', () => {
    const keyOf = (key: string) => key
    expect(['cash', 'bank_transfer', 'cheque', 'stripe'].map((g) => phoneMethodLabel(t, g))).toEqual(['cash', 'bank', 'cheque', 'online'])
    expect(['esewa', 'khalti', 'fonepay', 'connectips'].map((g) => phoneMethodLabel(keyOf, g))).toEqual(['gateway.esewa', 'gateway.khalti', 'gateway.fonepay', 'gateway.connectips'])
  })
})

const inv = (id: string, status: string, dueDate: string, amountDue: number) =>
  ({ id, status, dueDate, issuedDate: '2026-10-01', amountDue, grandTotal: amountDue || 100, amountPaid: 0 }) as unknown as Invoice
const NOV = { year: 2026, month: 11 }
const DEC = { year: 2026, month: 12 }
const JAN = { year: 2027, month: 1 }

describe('Invoices', () => {
  const rows = [inv('late', 'issued', '2026-11-10', 500), inv('open', 'partially_paid', '2026-12-10', 300), inv('draft', 'draft', '2026-12-15', 200), inv('paid', 'paid', '2026-11-01', 0)]
  const g = invoiceGroups(t, { invoices: rows, months: [NOV, DEC, JAN], calendar: 'ad', today: '2026-11-22', monthLabel: (m) => `${m.month}/${m.year}` })

  it('Status (Issued, Draft, Overdue, Paid) · Month (only months with invoices due, one at a time)', () => {
    expect(ids(g)).toEqual([
      ['status', ['issued', 'draft', 'overdue', 'paid']],
      ['month', ['2026-11', '2026-12']],
    ])
    expect(filterSections(g)[1].type).toBe('single')
  })

  it('Paid lists the paid invoices; Written off is offered when some invoice is, or the link asks for it', () => {
    expect(run(rows, g, { status: ['paid'] }).map((i) => i.id)).toEqual(['paid'])
    const off = [...rows, inv('off', 'written_off', '2026-11-05', 0)]
    const withOff = invoiceGroups(t, { invoices: off, months: [NOV, DEC, JAN], calendar: 'ad', today: '2026-11-22', monthLabel: (m) => `${m.month}/${m.year}` })
    expect(ids(withOff)[0][1]).toEqual(['issued', 'draft', 'overdue', 'paid', 'written_off'])
    expect(run(off, withOff, { status: ['written_off'] }).map((i) => i.id)).toEqual(['off'])
    expect(run(off, withOff, { status: ['paid', 'written_off'] }).map((i) => i.id)).toEqual(['paid', 'off'])
    const asked = invoiceGroups(t, { invoices: rows, months: [NOV], calendar: 'ad', today: '2026-11-22', monthLabel: (m) => `${m.month}/${m.year}`, value: { status: ['written_off'] } })
    expect(ids(asked)[0][1]).toContain('written_off')
  })

  it('Overdue more than 30 days: open, owing and due more than 30 days before today; offered when some invoice is, or the link asks', () => {
    // 4 more than 30 days late, 10 from 1 to 30 days late (today is 2026-11-22).
    const over = ['2026-10-22', '2026-10-01', '2026-09-15', '2026-08-01'].map((d, n) => inv(`o${n}`, n === 1 ? 'partially_paid' : 'issued', d, 100))
    const under = Array.from({ length: 10 }, (_, n) => inv(`u${n}`, 'issued', `2026-11-${String(12 + n).padStart(2, '0')}`, 100))
    const settled = [inv('paidLong', 'paid', '2026-08-01', 0), inv('draftLong', 'draft', '2026-08-01', 100)]
    const all = [...over, ...under, ...settled]
    const late = invoiceGroups(t, { invoices: all, months: [NOV], calendar: 'ad', today: '2026-11-22', monthLabel: (m) => `${m.month}/${m.year}` })
    expect(ids(late)[0][1]).toEqual(['issued', 'draft', 'overdue', 'over30', 'paid'])
    expect(run(all, late, { status: ['over30'] }).map((i) => i.id)).toEqual(['o0', 'o1', 'o2', 'o3'])
    expect(run(all, late, { status: ['overdue'] })).toHaveLength(14)
    // Exactly 30 days late is not more than 30.
    expect(run([inv('d30', 'issued', '2026-10-23', 100)], late, { status: ['over30'] })).toHaveLength(0)
    // Nothing that late, no option; a link that asks keeps it, so its chip shows.
    expect(ids(g)[0][1]).not.toContain('over30')
    const asked = invoiceGroups(t, { invoices: rows, months: [NOV], calendar: 'ad', today: '2026-11-22', monthLabel: (m) => `${m.month}/${m.year}`, value: { status: ['over30'] } })
    expect(ids(asked)[0][1]).toContain('over30')
  })

  it('Issued is open and not yet late, Overdue is late; OR within, AND across', () => {
    expect(run(rows, g, { status: ['issued'] }).map((i) => i.id)).toEqual(['open'])
    expect(run(rows, g, { status: ['overdue'] }).map((i) => i.id)).toEqual(['late'])
    expect(run(rows, g, { status: ['issued', 'overdue', 'draft'] }).map((i) => i.id)).toEqual(['late', 'open', 'draft'])
    expect(run(rows, g, { status: ['issued', 'draft'], month: '2026-12' }).map((i) => i.id)).toEqual(['open', 'draft'])
    expect(run(rows, g, { month: '2026-11' }).map((i) => i.id)).toEqual(['late', 'paid'])
  })

  it('reads older links as chips: Late, Drafts, a status (Paid and Written off too), a month', () => {
    expect(invoiceFilters({ late: true, month: 'all' }, {})).toEqual({ status: ['overdue'] })
    expect(invoiceFilters({ flag: 'drafts' }, {})).toEqual({ status: ['draft'] })
    expect(invoiceFilters({ chip: 'open' }, {})).toEqual({ status: ['issued', 'overdue'] })
    expect(invoiceFilters({ status: 'partially_paid', month: '2026-12' }, {})).toEqual({ status: ['issued'], month: '2026-12' })
    expect(invoiceFilters({ chip: 'paid' }, {})).toEqual({ status: ['paid'] })
    expect(invoiceFilters({ status: 'paid' }, {})).toEqual({ status: ['paid'] })
    expect(invoiceFilters({ chip: 'written_off' }, {})).toEqual({ status: ['written_off'] })
    expect(invoiceFilters({ status: 'written_off' }, {})).toEqual({ status: ['written_off'] })
    // A cancelled invoice is on no list: nothing to narrow to, so no chip.
    expect(invoiceFilters({ status: 'cancelled' }, {})).toEqual({})
    expect(invoiceFilters({ late: true, filters: 'month:2026-11' }, { month: ['2026-11'] })).toEqual({ month: ['2026-11'] })
  })
})

const account = (id: string, gradeLevel?: string) => ({ id, gradeLevel, balance: 100 }) as unknown as StudentAccount

describe('Accounts', () => {
  it('Grade from the loaded accounts, in school order, when there are two or more', () => {
    const rows = [account('a', '10'), account('b', 'LKG'), account('c', '2'), account('d', '2'), account('e')]
    const g = accountGroups(t, rows, (code) => `Grade ${code}`)
    expect(ids(g)).toEqual([['status', ['all']], ['grade', ['LKG', '2', '10']]])
    expect(run(rows, g, { grade: ['2', 'LKG'] }).map((a) => a.id)).toEqual(['b', 'c', 'd'])
    // Status is the server's: Any status narrows no row.
    expect(run(rows, g, { status: 'all' })).toHaveLength(rows.length)
    expect(ids(accountGroups(t, [account('a', '5'), account('b', '5')], String))).toEqual([['status', ['all']]])
    expect(['UKG', '1', 'NUR'].sort(byGrade)).toEqual(['NUR', 'UKG', '1'])
    // The one finance order (S3-13): ECD after UKG, as the bill and fee pages list it.
    expect(['ECD', 'LKG', '1'].sort(byGrade)).toEqual(['LKG', 'ECD', '1'])
  })

  it('reads a desktop grade link as the Grade chip', () => {
    expect(accountFilters({ grade: '5' }, {})).toEqual({ grade: ['5'] })
    expect(accountFilters({ status: 'all' }, {})).toEqual({ status: 'all' })
    expect(accountFilters({ grade: '5', filters: 'grade:6' }, { grade: ['6'] })).toEqual({ grade: ['6'] })
  })
})
