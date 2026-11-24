import { describe, it, expect } from 'vitest'
import type { AgreementListItem } from '@edforge/types'
import { buildAgreementsView, matchesQuery, rowOf } from '../agreement-view'

const today = '2026-11-21'
const ag = (id: string, o: Partial<AgreementListItem> = {}): AgreementListItem =>
  ({
    id, title: `Agreement ${id}`, status: 'active', effectiveFrom: '2026-04-14', effectiveTo: '2027-04-13', createdAt: '2026-05-01',
    payer: { name: 'Santosh Chaudhary', phone: '9800000000' }, studentIds: ['s1'], studentNames: [{ studentId: 's1', name: 'Aashik Chaudhary' }],
    coveredFeeTypes: ['transport'], terms: { agreementType: 'fixed_total', totalAmount: 20000, allocation: [{ studentId: 's1', amount: 20000 }] },
    figures: { billed: 20000, collected: 20000, outstanding: 0, lateInvoiceCount: 0 }, ...o,
  }) as AgreementListItem

const items = [
  ag('behind', { studentIds: ['a', 'b'], studentNames: [{ studentId: 'a', name: 'Aadesh Chaudhary' }, { studentId: 'b', name: 'Aashik Chaudhary' }], figures: { billed: 20000, collected: 17000, outstanding: 3000, lateInvoiceCount: 1 } }),
  ag('nobill', { figures: undefined, terms: { agreementType: 'fixed_total', totalAmount: 64000, allocation: [{ studentId: 's1', amount: 64000 }] }, payer: { name: 'Shiv Yadav' }, studentNames: [{ studentId: 's1', name: 'Rohan Yadav' }] }),
  ag('ending', { effectiveTo: '2026-12-01', coveredFeeTypes: ['hostel'] }),
  ag('draft', { status: 'draft', figures: undefined }),
  ag('cancelled', { status: 'cancelled' }),
  ag('old', { status: 'superseded' }),
  ag('test', { title: 'WAVE smoke (test)', payer: { name: 'QA Test Payer' }, status: 'cancelled' }),
]
const build = (search = {}) => buildAgreementsView({ items, search, today, yearStart: '2026-04-14', calendar: 'bs' })

describe('buildAgreementsView', () => {
  it('counts chips that add up, with superseded among the ended', () => {
    const v = build()
    expect(v.chips).toEqual({ in_force: 3, draft: 1, ended: 3, all: 7 })
    expect(v.rows.map((r) => r.agreement.id)).toEqual(['behind', 'nobill', 'ending'])
  })

  it('counts the to-do flags', () => {
    expect(build().flags).toEqual({ draft: 1, behind: 1, not_billed: 1, ending: 1, test: 1 })
  })

  it('sums the band from agreements in force only', () => {
    expect(build().band).toEqual({ agreements: 3, children: 3, families: 1, singles: 2, agreed: 104000, billed: 40000, collected: 37000, outstanding: 3000, notBilled: 64000 })
  })

  it('searches every standing, by every word, in names, payer and phone', () => {
    expect(build({ q: 'aashik chaud', chip: 'draft' }).rows.map((r) => r.agreement.id)).toContain('behind')
    expect(build({ q: 'qa test' }).rows.map((r) => r.agreement.id)).toEqual(['test'])
    expect(build({ q: '9800000000' }).rows.length).toBe(5)
    expect(matchesQuery(rowOf(items[1]!, today, '2026-04-14', 'bs'), 'rohan yadav')).toBe(true)
  })

  it('a flag looks across standings and a fee narrows what is shown', () => {
    expect(build({ flag: 'draft' }).rows.map((r) => r.agreement.id)).toEqual(['draft'])
    expect(build({ fee: 'hostel' }).rows.map((r) => r.agreement.id)).toEqual(['ending'])
  })

  it('sorts by attention first, then by owed or end date when asked', () => {
    expect(build({ chip: 'all' }).rows[0]!.agreement.id).toBe('behind')
    expect(build({ sort: 'ends' }).rows[0]!.agreement.id).toBe('ending')
    expect(build({ chip: 'all', sort: 'owed' }).rows[0]!.agreement.id).toBe('behind')
  })
})
