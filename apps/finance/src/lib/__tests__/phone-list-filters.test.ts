/**
 * The Finance phone lists' filter groups (#762, spec §6.5): the groups each
 * list offers, OR within a group and AND across groups, the count equal to
 * the rows the list then shows, and older links read as chips.
 */
import { describe, expect, it } from 'vitest'
import { applyFilters, filterMatchers, filterSections, type FilterGroup, type FilterValue } from '@edforge/ui'
import type { Invoice, Payment, StudentAccount } from '@edforge/types'
import { accountFilters, accountGroups, byGrade, invoiceFilters, invoiceGroups, paymentFilters, paymentGroups, phoneMethodLabel } from '../phone-list-filters'

const t = (key: string) => key.split('.').pop() ?? key
const ids = <T,>(groups: FilterGroup<T>[]) => filterSections(groups).map((s) => [s.id, s.options.map((o) => o.value)])
const run = <T,>(rows: T[], groups: FilterGroup<T>[], value: FilterValue) => applyFilters(rows, value, filterMatchers(groups))

const TZ = 'Asia/Kathmandu'
const pay = (id: string, gateway: string, paidAt: string) => ({ id, gateway, paidAt, createdAt: `${paidAt}T05:00:00Z`, amount: 100, status: 'completed' }) as unknown as Payment

describe('Payments', () => {
  const rows = [pay('a', 'cash', '2026-11-22'), pay('b', 'bank_transfer', '2026-11-22'), pay('c', 'cheque', '2026-11-21'), pay('d', 'cash', '2026-11-20')]
  const groups = (payments = rows, inView = (_: string) => true, twins: ReadonlyMap<string, string> = new Map(), value?: FilterValue) =>
    paymentGroups(t, { payments, timeZone: TZ, today: '2026-11-22', yesterday: '2026-11-21', inView, twins, value })

  it('Method (Cash, Bank, Cheque) · Day (Today, Yesterday); OR within, AND across', () => {
    const g = groups()
    expect(ids(g)).toEqual([
      ['method', ['cash', 'bank_transfer', 'cheque']],
      ['day', ['today', 'yesterday']],
    ])
    expect(run(rows, g, { method: ['cash', 'cheque'] }).map((p) => p.id)).toEqual(['a', 'c', 'd'])
    expect(run(rows, g, { day: ['today', 'yesterday'] }).map((p) => p.id)).toEqual(['a', 'b', 'c'])
    expect(run(rows, g, { method: ['cash', 'cheque'], day: ['today'] }).map((p) => p.id)).toEqual(['a'])
  })

  it('offers Online only when some came in online, and a day only when it is in the month on screen', () => {
    expect(ids(groups([...rows, pay('e', 'esewa', '2026-11-22')]))[0][1]).toContain('online')
    expect(ids(groups(rows, (day) => day.startsWith('2026-10')))).toEqual([['method', ['cash', 'bank_transfer', 'cheque']]])
  })

  it('names a method on the rows with the same short word as its chip', () => {
    const chips = Object.fromEntries(filterSections(groups([...rows, pay('e', 'esewa', '2026-11-22')]))[0].options.map((o) => [o.value, o.label]))
    expect(['cash', 'bank_transfer', 'cheque', 'stripe'].map((g) => phoneMethodLabel(t, g))).toEqual(['cash', 'bank', 'cheque', 'online'])
    expect(phoneMethodLabel(t, 'bank_transfer')).toBe(chips.bank_transfer)
    expect(chips.online).toBe('online')
  })

  it('FIT-6: a wallet recorded at the counter shows its own name on the row and is found under Online', () => {
    const keyOf = (key: string) => key
    expect(['esewa', 'khalti', 'fonepay', 'connectips'].map((g) => phoneMethodLabel(keyOf, g))).toEqual(['gateway.esewa', 'gateway.khalti', 'gateway.fonepay', 'gateway.connectips'])
    const wallets = [pay('e', 'esewa', '2026-11-22'), pay('f', 'fonepay', '2026-11-22'), pay('k', 'khalti', '2026-11-21'), pay('i', 'connectips', '2026-11-21')]
    const all = [...rows, ...wallets]
    expect(run(all, groups(all), { method: ['online'] }).map((p) => p.id)).toEqual(['e', 'f', 'k', 'i'])
  })

  it('To check: twice, part refunded and voided, each offered when some payment has it or the link asks for it', () => {
    const refunded = { ...pay('r', 'cash', '2026-11-22'), status: 'partially_refunded', refunds: [{ status: 'completed', amount: 40 }] } as unknown as Payment
    const voided = { ...pay('v', 'cash', '2026-11-22'), status: 'cancelled', metadata: { voidedAt: '2026-11-22T06:00:00Z' } } as unknown as Payment
    const all = [...rows, refunded, voided]
    const twins = new Map([['a', 'b'], ['b', 'a']])
    const g = groups(all, undefined, twins)
    expect(ids(g)[2]).toEqual(['flag', ['twice', 'refunded', 'voided']])
    expect(run(all, g, { flag: ['twice'] }).map((p) => p.id)).toEqual(['a', 'b'])
    expect(run(all, g, { flag: ['refunded', 'voided'] }).map((p) => p.id)).toEqual(['r', 'v'])
    expect(run(all, g, { flag: ['twice'], method: ['cash'] }).map((p) => p.id)).toEqual(['a'])
    // Nothing flagged, no group; a link that asks keeps its option, so its chip shows.
    expect(ids(groups()).map(([id]) => id)).toEqual(['method', 'day'])
    expect(ids(groups(rows, undefined, new Map(), { flag: ['twice'] }))[2]).toEqual(['flag', ['twice']])
  })

  it('reads a desktop method or flag link as its chip, and the phone’s own filters first', () => {
    expect(paymentFilters({ method: 'cheque' }, {})).toEqual({ method: ['cheque'] })
    expect(paymentFilters({ flag: 'twice' }, {})).toEqual({ flag: ['twice'] })
    expect(paymentFilters({ method: 'cash', flag: 'voided' }, {})).toEqual({ method: ['cash'], flag: ['voided'] })
    expect(paymentFilters({ method: 'cheque', flag: 'twice', filters: 'day:today' }, { day: ['today'] })).toEqual({ day: ['today'] })
    expect(paymentFilters({}, {})).toEqual({})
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
