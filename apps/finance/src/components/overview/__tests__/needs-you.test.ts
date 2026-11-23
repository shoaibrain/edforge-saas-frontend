import { describe, it, expect } from 'vitest'
import type { AgreementListItem } from '@edforge/types'
import { needsYou } from '../needs-you'
import { summaryOf } from '../../../lib/finance/__tests__/summary-fixture'

const years = (startDate: string) => [{ yearId: 'y', name: '2083-academic-year', status: 'active', isCurrent: true }, { yearId: 't', name: '2084', status: 'planning', startDate }]

describe('needsYou', () => {
  it("lists the year's late invoices and drafts from the server summary, most money first", () => {
    const summary = summaryOf({
      agingReport: [
        { label: 'Current', minDays: 0, maxDays: 0, count: 4, amount: 9000 },
        { label: '1-30 days', minDays: 1, maxDays: 30, count: 2, amount: 3000 },
        { label: '31-60 days', minDays: 31, maxDays: 60, count: 0, amount: 0 },
        { label: '61-90 days', minDays: 61, maxDays: 90, count: 1, amount: 2500 },
        { label: '90+ days', minDays: 91, maxDays: null, count: 1, amount: 1500 },
      ],
      pastDuePartiallyPaid: { count: 1, amount: 1200 },
      draftTotals: { count: 3, amount: 8400 },
    })
    const needs = needsYou({ summary, fees: [], agreements: [], years: [{ yearId: 'y', name: '2083', status: 'active' }], yearId: 'y', today: '2026-11-22' })
    expect(needs.map((n) => [n.id, n.count, n.money])).toEqual([
      ['drafts', 3, 8400],
      ['late', 4, 7000],
    ])
    expect(needs.find((n) => n.id === 'late')?.extra).toEqual({ over60: 2, partPaid: 1 })
  })

  it('says nothing about late invoices or drafts until the summary arrives', () => {
    expect(needsYou({ summary: undefined, fees: [], agreements: [], years: [], yearId: 'y', today: '2026-11-22' })).toEqual([])
  })

  it('counts active agreements behind on a late invoice they priced', () => {
    const behind = { id: 'a1', title: 'Sibling terms', status: 'active', effectiveFrom: '2026-04-14', effectiveTo: '2027-04-13', studentIds: ['s1'], payer: { name: 'Family' }, figures: { billed: 9000, collected: 3000, outstanding: 6000, lateInvoiceCount: 1 } } as unknown as AgreementListItem
    const needs = needsYou({ summary: summaryOf(), fees: [], agreements: [behind], years: [], yearId: 'y', today: '2026-11-22' })
    expect(needs).toEqual([{ id: 'agreements', count: 1, money: 6000 }])
  })

  it("asks for next year's fees only for a planned year that has not started", () => {
    const run = (startDate: string) => needsYou({ summary: summaryOf(), fees: [], agreements: [], years: years(startDate), yearId: 'y', today: '2026-11-22' }).map((n) => n.id)
    expect(run('2026-05-01')).not.toContain('nextYear')
    expect(run('2099-04-15')).not.toContain('nextYear')
    expect(run('2027-04-14')).toContain('nextYear')
    const set = needsYou({ summary: summaryOf(), fees: [{ academicYearId: 't' }], agreements: [], years: years('2027-04-14'), yearId: 'y', today: '2026-11-22' })
    expect(set.map((n) => n.id)).not.toContain('nextYear')
  })
})
