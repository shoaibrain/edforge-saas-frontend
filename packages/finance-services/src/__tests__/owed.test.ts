import { describe, expect, it } from 'vitest'
import { PARITY, PARITY_LATE_AGES } from '../../../../test-utils/fixtures/parity-school'
import { isLate, isNotDue, lateAgeOf, owedSummary, type OwedFigures } from '../utils/owed'

/** The parity school's dashboard summary, as the server sends it (61-90 and 90+ apart). */
const parity = () => ({
  totalInvoiced: PARITY.billed,
  totalCollected: PARITY.collectedYear,
  outstanding: PARITY.owed,
  previousBalanceOutstanding: PARITY.previousDues,
  previousBalanceAccounts: PARITY.previousDuesAccounts,
  agingReport: [
    { label: 'Current', minDays: 0, maxDays: 0, count: PARITY.invoices - PARITY.paidInvoices - PARITY.lateInvoices1to30 - PARITY.lateInvoices31to60 - PARITY.lateInvoicesOver60, amount: PARITY.notDue },
    { label: '1-30', minDays: 1, maxDays: 30, count: PARITY.lateInvoices1to30, amount: PARITY.late1to30 },
    { label: '31-60', minDays: 31, maxDays: 60, count: PARITY.lateInvoices31to60, amount: PARITY.late31to60 },
    { label: '61-90', minDays: 61, maxDays: 90, count: 60, amount: 700_000 },
    { label: '90+', minDays: 91, maxDays: null, count: PARITY.lateInvoicesOver60 - 60, amount: PARITY.lateOver60 - 700_000 },
  ],
})

describe('owedSummary (S3-07, L-1): one owed for every surface', () => {
  it('owed is the open invoices, and is not due + late, with the parity figures', () => {
    const s = owedSummary(parity()) as OwedFigures
    expect(s.ok).toBe(true)
    expect(s.owed).toBe(PARITY.owed)
    expect(s.notDue.amount).toBe(PARITY.notDue)
    expect(s.late.amount).toBe(PARITY.late)
    expect(s.notDue.amount + s.late.amount).toBe(s.owed)
  })

  it('late ages are 1–30, 31–60 and 60+ (61-90 with 90+), and sum to late', () => {
    const s = owedSummary(parity()) as OwedFigures
    for (const [age, amount, invoices] of PARITY_LATE_AGES) expect(s.lateAges[age]).toEqual({ amount, invoices })
    expect(Object.values(s.lateAges).reduce((n, a) => n + a.amount, 0)).toBe(s.late.amount)
    expect(Object.values(s.lateAges).reduce((n, a) => n + a.invoices, 0)).toBe(s.late.invoices)
  })

  it('keeps previous dues apart from owed', () => {
    const s = owedSummary(parity()) as OwedFigures
    expect(s.previousDues).toEqual({ amount: PARITY.previousDues, accounts: PARITY.previousDuesAccounts })
    expect(s.owed).toBe(PARITY.owed)
    expect((owedSummary({ ...parity(), previousBalanceOutstanding: 0 }) as OwedFigures).previousDues).toBeNull()
    expect((owedSummary({ ...parity(), previousBalanceOutstanding: undefined }) as OwedFigures).previousDues).toBeNull()
  })

  it('paid so far is collected ÷ billed by value', () => {
    const s = owedSummary(parity()) as OwedFigures
    expect(s.paidSoFar.collected).toBe(PARITY.collectedYear)
    expect(s.paidSoFar.billed).toBe(PARITY.billed)
    expect(s.paidSoFar.rate).toBeCloseTo((PARITY.collectedYear / PARITY.billed) * 100, 6)
    expect((owedSummary({ ...parity(), totalInvoiced: 0, totalCollected: 0 }) as OwedFigures).paidSoFar.rate).toBeNull()
  })

  it('reports a mismatch, with no figure, when the buckets do not add up to outstanding', () => {
    expect(owedSummary({ ...parity(), outstanding: PARITY.owed + 500 })).toEqual({ ok: false, reason: 'mismatch' })
    const noCurrent = parity()
    noCurrent.agingReport = noCurrent.agingReport.slice(1)
    expect(owedSummary(noCurrent)).toEqual({ ok: false, reason: 'mismatch' })
  })

  it('gives no figure from a read the server cut short', () => {
    expect(owedSummary({ ...parity(), truncated: true })).toEqual({ ok: false, reason: 'truncated' })
  })

  it('reads a bucket by its days, whatever its label', () => {
    expect(isNotDue({ maxDays: 0 })).toBe(true)
    expect(isLate({ minDays: 0 })).toBe(false)
    expect([1, 30, 31, 60, 61, 91].map((minDays) => lateAgeOf({ minDays }))).toEqual(['1-30', '1-30', '31-60', '31-60', '60+', '60+'])
  })
})
