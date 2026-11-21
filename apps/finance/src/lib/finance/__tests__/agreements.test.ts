import { describe, it, expect } from 'vitest'
import type { AgreementDetail, AgreementListItem, FeeStructure } from '@edforge/types'
import { agreedTotal, concession, cyclesInTerm, settlement, sharesOf, standardForTerm, standingOf, termOnYear } from '../agreements'

const row = (o: Partial<AgreementListItem>): AgreementListItem =>
  ({ status: 'active', effectiveFrom: '2026-09-01', effectiveTo: '2027-06-30', title: 'Chaudhary siblings 2083', payer: { name: 'Santosh Chaudhary' }, studentNames: [], figures: { billed: 20000, collected: 17000, outstanding: 3000, lateInvoiceCount: 1 }, ...o }) as AgreementListItem

describe('standingOf', () => {
  const today = '2026-11-21'
  it('reads an active agreement in its term as in force, behind when an invoice is late', () => {
    expect(standingOf(row({}), today)).toMatchObject({ standing: 'in_force', behind: true, notBilledYet: false, ending: false, daysLeft: 221, test: false })
  })
  it('flags not billed yet, ending within 30 days, and test records', () => {
    expect(standingOf(row({ figures: undefined }), today).notBilledYet).toBe(true)
    expect(standingOf(row({ effectiveTo: '2026-12-10' }), today)).toMatchObject({ ending: true, daysLeft: 19 })
    expect(standingOf(row({ title: 'WAVE smoke (test)' }), today).test).toBe(true)
    expect(standingOf(row({ payer: { name: 'QA Test Payer' } }), today).test).toBe(true)
  })
  it('ends cancelled, superseded and past-term agreements, and keeps drafts and future ones apart', () => {
    expect(standingOf(row({ status: 'cancelled' }), today)).toMatchObject({ standing: 'ended', ended: 'cancelled' })
    expect(standingOf(row({ status: 'superseded' }), today)).toMatchObject({ standing: 'ended', ended: 'superseded' })
    expect(standingOf(row({ effectiveTo: '2026-11-01' }), today)).toMatchObject({ standing: 'ended', ended: 'expired', daysLeft: 0 })
    expect(standingOf(row({ status: 'draft' }), today).standing).toBe('draft')
    expect(standingOf(row({ effectiveFrom: '2026-12-16' }), today).standing).toBe('upcoming')
  })
})

describe('termOnYear', () => {
  it('places the term and today on the school year (AD calendar for a readable test)', () => {
    const t = termOnYear('2026-07-01', '2026-12-31', '2026-01-01', 'ad', '2026-11-21')
    expect(t.left).toBe(50)
    expect(t.width).toBeGreaterThan(49)
    expect(t.today).toBeGreaterThan(85)
    expect(t).toMatchObject({ termDays: 184, dayOfTerm: 144, daysLeft: 40 })
  })
  it('clamps a term that starts before the year and has no today outside it', () => {
    const t = termOnYear('2025-12-01', '2026-03-31', '2026-01-01', 'ad', '2027-02-01')
    expect(t.left).toBe(0)
    expect(t.today).toBeNull()
    expect(t.daysLeft).toBe(0)
  })
  it('works on the Bikram Sambat calendar', () => {
    const t = termOnYear('2026-04-14', '2027-04-13', '2026-04-14', 'bs', '2026-11-21')
    expect(t.left).toBe(0)
    expect(t.width).toBeGreaterThan(99)
    expect(t.today).toBeGreaterThan(55)
    expect(t.today).toBeLessThan(65)
  })
})

describe('standard against agreed', () => {
  const fee = (o: Partial<FeeStructure>): FeeStructure => ({ id: 'f', name: 'Fee', feeType: 'exam', amount: 0, frequency: 'monthly', gradeLevels: [], isActive: true, taxRate: 0, ...o }) as FeeStructure
  const fees = [
    fee({ id: 'exam', name: 'Examination', feeType: 'exam', amount: 2000, frequency: 'quarterly' }),
    fee({ id: 'r1', name: 'Transport Route 1', feeType: 'transport', amount: 900, gradeLevels: ['3'] }),
    fee({ id: 'r2', name: 'Transport Route 2', feeType: 'transport', amount: 840, gradeLevels: ['2'] }),
    fee({ id: 'tui', name: 'Tuition', feeType: 'tuition', amount: 5000, taxRate: 13 }),
    fee({ id: 'adm', name: 'Admission', feeType: 'admission', amount: 20000, frequency: 'one_time' }),
  ]
  const kids = [{ studentId: 'aadesh', grade: '3' }, { studentId: 'aashik', grade: '2' }]

  it('counts billing cycles in the term', () => {
    expect(cyclesInTerm('monthly', '2026-09-01', '2027-06-30', 'ad')).toBe(10)
    expect(cyclesInTerm('quarterly', '2026-09-01', '2027-06-30', 'ad')).toBe(4)
    expect(cyclesInTerm('one_time', '2026-09-01', '2027-06-30', 'ad')).toBe(1)
  })

  it('prices each child at their own grade\'s fee for the term and leaves taxed fees out', () => {
    const s = standardForTerm(fees, kids, ['exam', 'transport', 'tuition'], '2026-09-01', '2027-06-30', 'ad')
    expect(s.taxed).toEqual(['tuition'])
    expect(s.students.map((k) => k.total)).toEqual([8000 + 9000, 8000 + 8400])
    expect(s.total).toBe(33400)
    expect(s.students[0]!.lines.map((l) => [l.name, l.cycles, l.amount])).toEqual([['Examination', 4, 8000], ['Transport Route 1', 10, 9000]])
  })

  it('bills a once-ever fee once, and not at all when the child already has it', () => {
    expect(standardForTerm(fees, kids, ['admission'], '2026-09-01', '2027-06-30', 'ad', (s) => s === 'aadesh').students.map((k) => k.total)).toEqual([0, 20000])
  })

  it('reads agreed totals, shares and the concession', () => {
    const terms = { agreementType: 'fixed_total' as const, totalAmount: 20000, allocation: [{ studentId: 'aadesh', amount: 12000 }, { studentId: 'aashik', amount: 8000 }] }
    expect(agreedTotal(terms)).toBe(20000)
    expect(sharesOf(terms).get('aashik')).toBe(8000)
    expect(agreedTotal({ agreementType: 'per_student', lines: [{ studentId: 'a', amount: 4000 }, { studentId: 'a', amount: 2500.5 }] })).toBe(6500.5)
    expect(concession(20000, 29400)).toEqual({ off: 9400, percent: 32 })
    expect(concession(1000, 900)).toEqual({ off: -100, percent: -11 })
    expect(concession(5000, 0)).toEqual({ off: 0, percent: null })
  })
})

describe('settlement', () => {
  const detail = {
    effectiveFrom: '2026-09-01',
    effectiveTo: '2027-06-29',
    relatedInvoices: [
      { invoiceId: 'i1', invoiceNumber: 'INV-420-2609-0151', studentId: 'aadesh', status: 'paid', amount: 12900, issuedDate: '2026-09-06', dueDate: '2026-10-15', amountDue: 0 },
      { invoiceId: 'i2', invoiceNumber: 'INV-420-2609-0153', studentId: 'aashik', status: 'partially_paid', isOverdue: true, amount: 8000, issuedDate: '2026-09-06', dueDate: '2026-10-15', amountDue: 3000 },
    ],
    students: [
      { studentId: 'aadesh', resolved: true, progress: { allocation: 12000, billed: 12000, paid: 12000, outstanding: 0, notYetBilled: 0, invoiceCount: 1 } },
      { studentId: 'aashik', resolved: true, progress: { allocation: 8000, billed: 8000, paid: 5000, outstanding: 3000, notYetBilled: 0, invoiceCount: 1 } },
    ],
  } as unknown as AgreementDetail

  it('ending at its own end leaves only its open debt', () => {
    const s = settlement(detail, null, '2026-11-21')
    expect(s.owed).toEqual([{ invoiceId: 'i2', invoiceNumber: 'INV-420-2609-0153', studentId: 'aashik', amount: 3000, daysLate: 37 }])
    expect(s).toMatchObject({ owedTotal: 3000, paidAheadTotal: 0, mistakeAllowed: false, settled: false })
  })

  it('ending early works out what was paid beyond the days used', () => {
    const s = settlement(detail, '2027-01-13', '2026-11-21')
    // 302-day term, last day Jan 13: 135 days used, 167 not.
    // Aadesh paid his 12,000 in full: 12,000 × 167/302 comes back.
    // Aashik paid 5,000 of 8,000; the days he used cost 8,000 × 135/302 = 3,576.16, so 1,423.84 comes back, not all 5,000.
    expect(s.paidAhead).toEqual([{ studentId: 'aadesh', amount: 6635.76 }, { studentId: 'aashik', amount: 1423.84 }])
    expect(s.paidAheadTotal).toBe(8059.6)
  })

  it('allows "made by mistake" only while it priced nothing, and is settled with nothing owed', () => {
    const none = settlement({ ...detail, relatedInvoices: [] }, null, '2026-11-21')
    expect(none).toMatchObject({ mistakeAllowed: true, settled: true, owedTotal: 0 })
    const draft = settlement({ ...detail, relatedInvoices: [{ invoiceId: 'd', invoiceNumber: 'INV-D', status: 'draft', amount: 1, issuedDate: '' }] } as AgreementDetail, null, '2026-11-21')
    expect(draft).toMatchObject({ drafts: [{ invoiceNumber: 'INV-D' }], settled: false, mistakeAllowed: true })
  })
})
