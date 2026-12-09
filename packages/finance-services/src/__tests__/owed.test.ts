import { describe, expect, it } from 'vitest'
import { PARITY, PARITY_LATE_AGES } from '../../../../test-utils/fixtures/parity-school'
import { NEEDS_YOU_LATE_DAYS, agingItems, bucketDays, isLate, isNotDue, lateAgeOf, lateForNeedsYou, lateOf, owedAgeOfDays, owedAges, owedSummary, pastNeedsYou, type OwedFigures } from '../utils/owed'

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

  it('gives no figure, and does not throw, from a malformed or partial summary (S10-02)', () => {
    const bad = (patch: Record<string, unknown>) => owedSummary({ ...parity(), ...patch } as never)
    // A figure missing from the summary is incomplete, not a mismatch (#976 QA P0-1).
    const incomplete = { ok: false, reason: 'incomplete' }
    expect(bad({ agingReport: undefined })).toEqual(incomplete)
    expect(bad({ agingReport: null })).toEqual(incomplete)
    expect(bad({ agingReport: { Current: 1 } })).toEqual(incomplete)
    expect(bad({ agingReport: [null] })).toEqual(incomplete)
    expect(bad({ agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 2 }] })).toEqual(incomplete)
    expect(bad({ agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 2, amount: '100' }], outstanding: 100 })).toEqual(incomplete)
    expect(bad({ agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, amount: 100 }], outstanding: 100 })).toEqual(incomplete)
    expect(bad({ outstanding: undefined })).toEqual(incomplete)
    expect(bad({ outstanding: Number.NaN })).toEqual(incomplete)
    expect(agingItems({ Current: 1 } as never)).toEqual([])
  })

  it('gives no figure from a read the server cut short', () => {
    expect(owedSummary({ ...parity(), truncated: true })).toEqual({ ok: false, reason: 'truncated' })
  })

  it('leaves owed out of a malformed or partial summary — never 0, never a throw (#976 QA P0-1)', () => {
    const incomplete = { ok: false, reason: 'incomplete' }
    const bad = (patch: Record<string, unknown>) => ({ ...parity(), ...patch }) as unknown as Parameters<typeof owedSummary>[0]
    expect(owedSummary(null)).toEqual(incomplete)
    expect(owedSummary(undefined)).toEqual(incomplete)
    expect(owedSummary(bad({ outstanding: undefined }))).toEqual(incomplete)
    expect(owedSummary(bad({ outstanding: 'NaN' }))).toEqual(incomplete)
    expect(owedSummary(bad({ totalInvoiced: undefined }))).toEqual(incomplete)
    expect(owedSummary(bad({ totalCollected: null }))).toEqual(incomplete)
    expect(owedSummary(bad({ agingReport: undefined }))).toEqual(incomplete)
    expect(owedSummary(bad({ agingReport: { Current: 1 } }))).toEqual(incomplete)
    expect(owedSummary(bad({ agingReport: [...parity().agingReport, null] }))).toEqual(incomplete)
    expect(owedSummary(bad({ agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 1 }] }))).toEqual(incomplete)
  })

  it('reads a summary with nothing owed and no age buckets as a real 0', () => {
    const s = owedSummary({ ...parity(), outstanding: 0, agingReport: undefined as never }) as OwedFigures
    expect(s.ok).toBe(true)
    expect(s.owed).toBe(0)
  })

  it('agingItems skips a malformed report or bucket instead of throwing', () => {
    expect(agingItems({} as never)).toEqual([])
    expect(agingItems([null, { label: 'x', minDays: 0, maxDays: 0, count: 1, amount: 5 }] as never)).toEqual([{ days: 0, amount: 5, count: 1 }])
  })

  it('reads a bucket by its days, whatever its label', () => {
    expect(isNotDue({ maxDays: 0 })).toBe(true)
    expect(isLate({ minDays: 0 })).toBe(false)
    expect([1, 30, 31, 60, 61, 91].map((minDays) => lateAgeOf({ minDays }))).toEqual(['1-30', '1-30', '31-60', '31-60', '60+', '60+'])
  })
})

describe('owedAges (S3-09, W2-D2): one age rule for invoices and the server buckets', () => {
  it('ages days past due: not due, 1–30, 31–60, 60+', () => {
    expect([-3, 0, 1, 30, 31, 60, 61, 400].map(owedAgeOfDays)).toEqual(['notDue', 'notDue', '1-30', '1-30', '31-60', '31-60', '60+', '60+'])
  })

  it('gives a server bucket its days: 0 for Current, its first day once late, none when it straddles the due date', () => {
    expect(bucketDays({ minDays: 0, maxDays: 0 })).toBe(0)
    expect(bucketDays({ minDays: 61, maxDays: 90 })).toBe(61)
    expect(bucketDays({ minDays: 0, maxDays: 30 })).toBeNull()
  })

  it('ages invoices and server buckets to the same figures', () => {
    const fromBuckets = owedAges(agingItems(parity().agingReport))
    // The same money as invoices, one per bucket amount, aged by days past due.
    const fromInvoices = owedAges([
      { days: -9, amount: PARITY.notDue, count: fromBuckets.notDue.invoices },
      { days: 16, amount: PARITY.late1to30, count: PARITY.lateInvoices1to30 },
      { days: 47, amount: PARITY.late31to60, count: PARITY.lateInvoices31to60 },
      { days: 92, amount: PARITY.lateOver60, count: PARITY.lateInvoicesOver60 },
    ])
    expect(fromInvoices).toEqual(fromBuckets)
    expect(lateOf(fromBuckets)).toEqual({ amount: PARITY.late, invoices: PARITY.lateInvoices1to30 + PARITY.lateInvoices31to60 + PARITY.lateInvoicesOver60 })
  })

  it('leaves out what fits no age, rounds to the paisa and counts one invoice when no count is given', () => {
    const ages = owedAges([{ days: null, amount: 999 }, { days: 5, amount: 0.1 }, { days: 5, amount: 0.2 }])
    expect(ages['1-30']).toEqual({ amount: 0.3, invoices: 2 })
    expect(ages.notDue).toEqual({ amount: 0, invoices: 0 })
  })

  it('has one Needs-you threshold: late more than 30 days, the 31–60 and 60+ ages', () => {
    expect(NEEDS_YOU_LATE_DAYS).toBe(30)
    expect([30, 31].map(pastNeedsYou)).toEqual([false, true])
    const ages = owedAges(agingItems(parity().agingReport))
    expect(lateForNeedsYou(ages)).toEqual({ amount: PARITY.late31to60 + PARITY.lateOver60, invoices: PARITY.lateInvoices31to60 + PARITY.lateInvoicesOver60 })
  })
})

describe('owedSummary not-due split (R4B-5)', () => {
  const base = { outstanding: 300, totalInvoiced: 1000, totalCollected: 700 }
  it('splits not due into due later and due today when the server sends both and they add up', () => {
    const o = owedSummary({ ...base, agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 3, amount: 300, notDue: { count: 2, amount: 200 }, dueToday: { count: 1, amount: 100 } }] })
    expect(o.ok && o.notDueSplit).toEqual({ later: { amount: 200, invoices: 2 }, today: { amount: 100, invoices: 1 } })
  })
  it('gives no split from an older server or one that does not add up', () => {
    const old = owedSummary({ ...base, agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 3, amount: 300 }] })
    expect(old.ok && old.notDueSplit).toBeNull()
    const off = owedSummary({ ...base, agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 3, amount: 300, notDue: { count: 2, amount: 150 }, dueToday: { count: 1, amount: 100 } }] })
    expect(off.ok && off.notDueSplit).toBeNull()
  })
})
