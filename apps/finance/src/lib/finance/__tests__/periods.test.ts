import { describe, it, expect } from 'vitest'
import { billedForAll, invoiceLabel, normalisePeriodKey, termsOf } from '../periods'

describe('invoice labels', () => {
  it('are generated in one canonical form', () => {
    expect(invoiceLabel({ kind: 'month', month: { year: 2083, month: 8 } }, 'bs')).toBe('Mangsir 2083')
    expect(invoiceLabel({ kind: 'month', month: { year: 2026, month: 11 } }, 'ad')).toBe('November 2026')
    expect(invoiceLabel({ kind: 'term', termName: ' Second Term ', year: '2083' }, 'bs')).toBe('Second Term 2083')
    expect(invoiceLabel({ kind: 'year', year: '2083' }, 'bs')).toBe('Year 2083')
  })
  it('normalise as the server does', () => {
    expect(normalisePeriodKey('  Mangsir   २०८३ ')).toBe('mangsir 2083')
    expect(normalisePeriodKey('Lab – Shrawan')).toBe('lab-shrawan')
    expect(normalisePeriodKey('Mang\u200Bsir 2083')).toBe('mangsir 2083')
  })
})

describe('billed for all', () => {
  const invs = [
    { studentId: 'a', status: 'issued', billingPeriod: 'Mangsir 2083' },
    { studentId: 'b', status: 'draft', billingPeriod: 'mangsir 2083' },
    { studentId: 'c', status: 'cancelled', billingPeriod: 'Mangsir 2083' },
  ]
  it('needs every student to have a live invoice with the label', () => {
    expect(billedForAll('Mangsir 2083', ['a', 'b'], invs)).toBe(true)
    expect(billedForAll('Mangsir 2083', ['a', 'c'], invs)).toBe(false)
    expect(billedForAll('Mangsir 2083', [], invs)).toBe(false)
  })
})

describe('terms', () => {
  it('keeps term periods only, in date order', () => {
    const t = termsOf([
      { id: '2', name: 'Second Term', periodType: 'term', startDate: '2026-08-17' },
      { id: 'x', name: 'Q1', periodType: 'quarter', startDate: '2026-04-14' },
      { id: '1', name: 'First Term', periodType: 'term', startDate: '2026-04-14' },
    ])
    expect(t.map((p) => p.id)).toEqual(['1', '2'])
  })
  it('reads termType as the server sends it, leaving out inactive and test periods', () => {
    const t = termsOf(
      [
        { id: '3', name: 'Term 3', termType: 'quarter', startDate: '2026-10-26' },
        { id: 's', name: 'PR129-SMOKE-DELETEME', termType: 'quarter', startDate: '2027-01-15' },
        { id: '1', name: 'Term 1', termType: 'quarter', startDate: '2026-04-15' },
        { id: 'o', name: 'Old', termType: 'quarter', startDate: '2026-05-01', isActive: false },
        { id: 'y', name: 'Year', termType: 'full_year', startDate: '2026-04-15' },
      ],
      (name) => /smoke/i.test(name),
    )
    expect(t.map((p) => p.id)).toEqual(['1', '3'])
  })
})
