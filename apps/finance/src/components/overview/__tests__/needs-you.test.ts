import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { needsYou, phoneNeedsYou } from '../needs-you'

const age = (late: number, d60 = 0, oldest = 0) => ({ notDue: 0, d1_30: late - d60, d31_60: 0, d60plus: d60, late, lateForNeedsYou: d60, oldestDaysLate: oldest, previousDues: 0, total: late })
const row = (id: string, grade: string, over: Record<string, unknown> = {}) => ({ account: { studentId: id }, name: id, grade, owed: 0, previous: 0, other: 0, age: age(0), repeats: { fees: [], count: 0, owed: 0, invoiceIds: [] }, paidYear: 0, onAgreement: false, sameName: 0, open: [], ...over })
const fee = (id: string, over: Partial<FeeStructure> = {}): FeeStructure => ({
  id, schoolId: 's', name: id, academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 2800, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: ['1'], isActive: true, effectiveFrom: '2026-04-14', createdAt: '', updatedAt: '', ...over,
})

const NO_DRAFTS = { count: 0, amount: 0 }

describe('needsYou', () => {
  it('lists what to act on, most money first, each counted by its page rule', () => {
    const rows = [
      row('a', '1', { age: age(20000, 20000, 190), previous: 9000, repeats: { fees: [], count: 2, owed: 40000, invoiceIds: [] } }),
      row('b', '1', { age: age(3000, 0, 12) }),
      row('c', '1'),
      row('d', '1', { onAgreement: true }),
    ]
    const invoices = [
      { id: 'i1', studentId: 'c', status: 'issued', issuedDate: '2026-11-18', dueDate: '2026-12-16', grandTotal: 2800, amountPaid: 0, amountDue: 2800 },
    ]
    const needs = needsYou({
      rows: rows as never, invoices: invoices as never, drafts: { count: 1, amount: 1500 }, fees: [fee('pri'), fee('bus', { feeType: 'transport' })], agreements: [],
      years: [{ yearId: 'y', name: '2083', status: 'active', isCurrent: true }, { yearId: 'y2', name: '2084', status: 'planning', startDate: '2027-04-14' }], yearId: 'y', today: '2026-11-22', kind: 'bs',
    })
    expect(needs.map((n) => [n.id, n.count, n.money])).toEqual([
      ['twice', 1, 40000],
      ['late', 2, 23000],
      ['unbilled', 2, 5600],
      ['drafts', 1, 1500],
      ['nextYear', 0, 0],
    ])
    expect(needs.find((n) => n.id === 'late')?.extra).toMatchObject({ over30: 1, oldest: 190, previous: 9000, previousCount: 1 })
    expect(needs.find((n) => n.id === 'twice')?.extra).toEqual({ yearId: 'y' })
  })

  it("counts the year's drafts as the server reports them, and leaves the row out when there are none", () => {
    const run = (drafts: { count: number; amount: number }) => needsYou({ rows: [], invoices: [], drafts, fees: [], agreements: [], years: [], yearId: 'y', today: '2026-11-22', kind: 'bs' })
    expect(run({ count: 3, amount: 8400.5 }).find((n) => n.id === 'drafts')).toMatchObject({ count: 3, money: 8400.5 })
    expect(run(NO_DRAFTS).map((n) => n.id)).not.toContain('drafts')
  })

  it('asks for next year\'s fees only for a planned year that has not started', () => {
    const years = (startDate: string) => [{ yearId: 'y', name: '2083-academic-year', status: 'active', isCurrent: true }, { yearId: 't', name: '2084', status: 'planning', startDate }]
    const run = (startDate: string) => needsYou({ rows: [], invoices: [], drafts: NO_DRAFTS, fees: [], agreements: [], years: years(startDate), yearId: 'y', today: '2026-11-22', kind: 'bs' }).map((n) => n.id)
    expect(run('2026-05-01')).not.toContain('nextYear')
    expect(run('2099-04-15')).not.toContain('nextYear')
    const real = needsYou({ rows: [], invoices: [], drafts: NO_DRAFTS, fees: [], agreements: [], years: [{ yearId: 'y', name: '2083', status: 'active' }, { yearId: 'n', name: '2084-academic-year', status: 'planning', startDate: '2027-04-14' }], yearId: 'y', today: '2026-11-22', kind: 'bs' })
    expect(real.find((n) => n.id === 'nextYear')?.extra).toMatchObject({ year: '2084', yearId: 'n' })
  })
})

describe('phoneNeedsYou', () => {
  const aging = (over30: number) => [
    { label: 'Current', minDays: 0, maxDays: 0, count: 300, amount: 900000 },
    { label: '1-30 days', minDays: 1, maxDays: 30, count: 40, amount: 120000 },
    { label: '31-60 days', minDays: 31, maxDays: 60, count: over30, amount: over30 * 3000 },
  ]

  it('puts what is more than 30 days late first, then the drafts, each counted in invoices (board F1)', () => {
    expect(phoneNeedsYou({ agingReport: aging(6), draftTotals: { count: 2, amount: 5600 } })).toEqual([
      { id: 'late30', count: 6 },
      { id: 'drafts', count: 2 },
    ])
  })

  it('never counts the 1 to 30 days bucket as more than 30 days late', () => {
    expect(phoneNeedsYou({ agingReport: aging(0), draftTotals: NO_DRAFTS })).toEqual([])
  })

  it('counts accounts more than 30 days late when the server sends them, not invoices (edforge#1610)', () => {
    const summary = { agingReport: aging(9), draftTotals: NO_DRAFTS, overdueAccounts: { over30: 4, asOf: '2026-11-22' } }
    expect(phoneNeedsYou(summary)).toEqual([{ id: 'late30', count: 4, accounts: true }])
    // Zero accounts late leaves the row out, whatever the invoice buckets say.
    expect(phoneNeedsYou({ ...summary, overdueAccounts: { over30: 0, asOf: '2026-11-22' } })).toEqual([])
  })

  it('ends with the accounts that have an invoice due this week, when the server sends them (edforge#1611)', () => {
    const due = { from: '2026-12-05', to: '2026-12-11', count: 14, accountCount: 12, amount: 96000 }
    expect(phoneNeedsYou({ agingReport: aging(6), draftTotals: { count: 2, amount: 5600 }, agingDueNext7Days: due })).toEqual([
      { id: 'late30', count: 6 },
      { id: 'drafts', count: 2 },
      { id: 'dueWeek', count: 12, accounts: true },
    ])
    expect(phoneNeedsYou({ agingReport: [], draftTotals: NO_DRAFTS, agingDueNext7Days: { ...due, count: 0, accountCount: 0, amount: 0 } })).toEqual([])
  })

  it('leaves out a row with nothing to count, so a quiet school shows no Needs you', () => {
    expect(phoneNeedsYou({ agingReport: [], draftTotals: { count: 3, amount: 8400 } }).map((n) => n.id)).toEqual(['drafts'])
  })
})
