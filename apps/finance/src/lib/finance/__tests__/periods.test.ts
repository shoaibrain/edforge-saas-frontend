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
      { id: '2', periodType: 'term', startDate: '2026-08-17' },
      { id: 'x', periodType: 'quarter', startDate: '2026-04-14' },
      { id: '1', periodType: 'term', startDate: '2026-04-14' },
    ])
    expect(t.map((p) => p.id)).toEqual(['1', '2'])
  })
})
