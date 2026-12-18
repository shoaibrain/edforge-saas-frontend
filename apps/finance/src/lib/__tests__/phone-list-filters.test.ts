/**
 * The Finance phone lists' filter groups (#762, spec §6.5): the groups each
 * list offers, OR within a group and AND across groups, the count equal to
 * the rows the list then shows, and older links read as chips.
 */
import { describe, expect, it } from 'vitest'
import { applyFilters, filterMatchers, filterSections, type FilterGroup, type FilterValue } from '@edforge/ui'
import type { Payment, StudentAccount } from '@edforge/types'
import { accountFilters, accountGroups, byGrade, paymentFilters, paymentGroups, phoneMethodLabel } from '../phone-list-filters'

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
