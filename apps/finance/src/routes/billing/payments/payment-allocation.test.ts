import { describe, it, expect } from 'vitest'
import {
  allocateEverything,
  allocateOverdue,
  allocatedTotal,
  buildManualPaymentTargets,
  daysPastDue,
  previousBalanceKey,
  rowStanding,
  sanitizeAmountInput,
  spreadAmount,
  summarizeOwed,
  validatePaymentAllocation,
  type OpenInvoiceRow,
  type OwedInvoiceRow,
  type PreviousBalanceRow,
} from './payment-allocation'

const OPEN_INVOICES: OpenInvoiceRow[] = [
  { invoiceId: 'inv-1', amountDue: 5000 },
  { invoiceId: 'inv-2', amountDue: 3000 },
]

describe('validatePaymentAllocation — invoices only (family mode)', () => {
  it('accepts a valid partial allocation across siblings', () => {
    const result = validatePaymentAllocation(
      { 'inv-1': '5000', 'inv-2': '1000' },
      OPEN_INVOICES,
    )
    expect(result).toEqual({ valid: true, errors: [] })
  })

  it('rejects a single non-zero allocation — family mode needs ≥2 invoices', () => {
    const result = validatePaymentAllocation(
      { 'inv-1': '2500', 'inv-2': '0' },
      OPEN_INVOICES,
    )
    expect(result.valid).toBe(false)
    expect(result.errors).toContain('recordPayment.family.validation.minTwo')
  })

  it('rejects over-allocation beyond an invoice balance', () => {
    const result = validatePaymentAllocation(
      { 'inv-1': '6000', 'inv-2': '0' },
      OPEN_INVOICES,
    )
    expect(result.valid).toBe(false)
    expect(result.errors).toContain('recordPayment.family.validation.overAllocated')
  })

  it('rejects an all-zero allocation (nothing to pay)', () => {
    const result = validatePaymentAllocation(
      { 'inv-1': '0', 'inv-2': '0' },
      OPEN_INVOICES,
    )
    expect(result.valid).toBe(false)
    expect(result.errors).toContain('recordPayment.family.validation.noAllocation')
  })

  it('rejects an empty allocation map (no invoices touched)', () => {
    const result = validatePaymentAllocation({}, OPEN_INVOICES)
    expect(result.valid).toBe(false)
    expect(result.errors).toContain('recordPayment.family.validation.noAllocation')
  })

  it('rejects an allocation for an unknown invoice', () => {
    const result = validatePaymentAllocation(
      { 'inv-1': '1000', 'inv-999': '500' },
      OPEN_INVOICES,
    )
    expect(result.valid).toBe(false)
    expect(result.errors).toContain('recordPayment.family.validation.unknownInvoice')
  })

  it('rejects a negative amount', () => {
    const result = validatePaymentAllocation(
      { 'inv-1': '-100', 'inv-2': '0' },
      OPEN_INVOICES,
    )
    expect(result.valid).toBe(false)
    expect(result.errors).toContain('recordPayment.family.validation.negativeAmount')
  })

  it('rejects more than 20 non-zero allocations — backend applications.max(20)', () => {
    const manyInvoices: OpenInvoiceRow[] = Array.from(
      { length: 21 },
      (_, i) => ({ invoiceId: `inv-${i}`, amountDue: 1000 }),
    )
    const allocations = Object.fromEntries(
      manyInvoices.map((inv) => [inv.invoiceId, '100']),
    )
    const result = validatePaymentAllocation(allocations, manyInvoices)
    expect(result.valid).toBe(false)
    expect(result.errors).toContain(
      'recordPayment.family.validation.maxApplications',
    )
  })

  it('accepts exactly 20 non-zero allocations (backend ceiling inclusive)', () => {
    const manyInvoices: OpenInvoiceRow[] = Array.from(
      { length: 20 },
      (_, i) => ({ invoiceId: `inv-${i}`, amountDue: 1000 }),
    )
    const allocations = Object.fromEntries(
      manyInvoices.map((inv) => [inv.invoiceId, '100']),
    )
    expect(validatePaymentAllocation(allocations, manyInvoices)).toEqual({
      valid: true,
      errors: [],
    })
  })

  it('treats a non-numeric amount as zero (no crash), yielding noAllocation', () => {
    const result = validatePaymentAllocation(
      { 'inv-1': 'abc', 'inv-2': '' },
      OPEN_INVOICES,
    )
    expect(result.valid).toBe(false)
    expect(result.errors).toContain('recordPayment.family.validation.noAllocation')
  })
})

const ELDER = 'stu-elder'
const YOUNGER = 'stu-younger'
// Listed oldest due first, as the page lists them.
const INVOICES: OpenInvoiceRow[] = [
  { invoiceId: 'prior', amountDue: 4100, studentId: ELDER },
  { invoiceId: 'kartik', amountDue: 4100, studentId: ELDER },
]
const PREVIOUS: PreviousBalanceRow[] = [{ studentId: ELDER, remaining: 22550 }]
const prev = previousBalanceKey

describe('validatePaymentAllocation — previous balances', () => {
  it('accepts a previous balance on its own', () => {
    expect(validatePaymentAllocation({ [prev(ELDER)]: '5000' }, INVOICES, PREVIOUS)).toEqual({
      valid: true,
      errors: [],
    })
  })

  it('accepts one invoice with the same student’s previous balance', () => {
    expect(
      validatePaymentAllocation({ kartik: '4100', [prev(ELDER)]: '22550' }, INVOICES, PREVIOUS).valid,
    ).toBe(true)
  })

  it('rejects one invoice with a sibling’s previous balance', () => {
    const result = validatePaymentAllocation(
      { kartik: '4100', [prev(YOUNGER)]: '500' },
      INVOICES,
      [{ studentId: YOUNGER, remaining: 3000 }],
    )
    expect(result.errors).toEqual(['recordPayment.family.validation.singleInvoiceOtherStudent'])
  })

  it('accepts two invoices with a sibling’s previous balance', () => {
    expect(
      validatePaymentAllocation(
        { prior: '4100', kartik: '4100', [prev(YOUNGER)]: '500' },
        INVOICES,
        [{ studentId: YOUNGER, remaining: 3000 }],
      ).valid,
    ).toBe(true)
  })

  it('rejects more than what remains of a previous balance', () => {
    const result = validatePaymentAllocation({ [prev(ELDER)]: '22550.01' }, INVOICES, PREVIOUS)
    expect(result.errors).toContain('recordPayment.family.validation.previousBalanceOverAllocated')
  })

  it('rejects a previous balance that is not on screen', () => {
    const result = validatePaymentAllocation({ [prev('someone-else')]: '10' }, INVOICES, PREVIOUS)
    expect(result.errors).toContain('recordPayment.family.validation.unknownInvoice')
  })

  it('counts previous balances toward the 20-entry ceiling', () => {
    const many: OpenInvoiceRow[] = Array.from({ length: 20 }, (_, i) => ({ invoiceId: `inv-${i}`, amountDue: 100 }))
    const allocations = { ...Object.fromEntries(many.map((inv) => [inv.invoiceId, '100'])), [prev(ELDER)]: '1' }
    expect(validatePaymentAllocation(allocations, many, PREVIOUS).errors).toEqual([
      'recordPayment.family.validation.maxApplications',
    ])
  })

  it('student mode accepts a single invoice on its own', () => {
    expect(
      validatePaymentAllocation({ kartik: '4100' }, INVOICES, PREVIOUS, { allowSingleInvoice: true }).valid,
    ).toBe(true)
  })
})

describe('buildManualPaymentTargets', () => {
  it('one invoice and nothing else is the single-invoice request', () => {
    expect(buildManualPaymentTargets({ kartik: '4100', prior: '' }, INVOICES, PREVIOUS)).toEqual({
      invoiceId: 'kartik',
      amount: 4100,
    })
  })

  it('the principal’s scenario: both invoices and the arrears, invoices first', () => {
    expect(
      buildManualPaymentTargets({ [prev(ELDER)]: '22550', kartik: '4100', prior: '4100' }, INVOICES, PREVIOUS),
    ).toEqual({
      applications: [
        { invoiceId: 'prior', amount: 4100 },
        { invoiceId: 'kartik', amount: 4100 },
        { targetType: 'opening_balance', studentId: ELDER, amount: 22550 },
      ],
      amount: 30750,
    })
  })

  it('a previous balance on its own is an applications request', () => {
    expect(buildManualPaymentTargets({ [prev(ELDER)]: '5000' }, INVOICES, PREVIOUS)).toEqual({
      applications: [{ targetType: 'opening_balance', studentId: ELDER, amount: 5000 }],
      amount: 5000,
    })
  })

  it('one invoice with a previous balance is an applications request', () => {
    const targets = buildManualPaymentTargets({ kartik: '4100', [prev(ELDER)]: '100' }, INVOICES, PREVIOUS)
    expect('applications' in targets && targets.applications).toHaveLength(2)
  })

  it('the total always equals the rounded entries, to the paisa', () => {
    const targets = buildManualPaymentTargets(
      { prior: '0.1', kartik: '0.2', [prev(ELDER)]: '1000.005' },
      INVOICES,
      PREVIOUS,
    )
    if (!('applications' in targets)) throw new Error('expected applications')
    const sum = targets.applications.reduce((s, a) => s + Math.round(a.amount * 100), 0)
    expect(Math.round(targets.amount * 100)).toBe(sum)
    expect(targets.amount).toBe(1000.31)
  })

  it('leaves out blank, zero and negative rows', () => {
    expect(
      buildManualPaymentTargets({ prior: '', kartik: '-5', [prev(ELDER)]: '10' }, INVOICES, PREVIOUS),
    ).toEqual({
      applications: [{ targetType: 'opening_balance', studentId: ELDER, amount: 10 }],
      amount: 10,
    })
  })
})

describe('spreadAmount', () => {
  it('fills invoices in the order given, then the previous balance', () => {
    expect(spreadAmount(10000, INVOICES, PREVIOUS)).toEqual({
      allocations: { prior: '4100', kartik: '4100', [prev(ELDER)]: '1800' },
      unallocated: 0,
    })
  })

  it('stops at the first invoice when the amount is small', () => {
    expect(spreadAmount(1000, INVOICES, PREVIOUS).allocations).toEqual({
      prior: '1000',
      kartik: '',
      [prev(ELDER)]: '',
    })
  })

  it('reports what could not be placed once everything is full', () => {
    expect(spreadAmount(31000, INVOICES, PREVIOUS).unallocated).toBe(250)
  })

  it('a student with only a previous balance gets it all there', () => {
    expect(spreadAmount(500, [], PREVIOUS)).toEqual({
      allocations: { [prev(ELDER)]: '500' },
      unallocated: 0,
    })
  })
})

describe('allocateEverything / allocatedTotal', () => {
  it('everything owed is every invoice and the whole previous balance', () => {
    const all = allocateEverything(INVOICES, PREVIOUS)
    expect(all).toEqual({ prior: '4100', kartik: '4100', [prev(ELDER)]: '22550' })
    expect(allocatedTotal(all)).toBe(30750)
  })

  it('the total ignores blank and non-numeric rows', () => {
    expect(allocatedTotal({ a: '', b: 'abc', c: '12.5', d: '-3' })).toBe(12.5)
  })
})

describe('summarizeOwed — the figures around the allocation table', () => {
  const NOW = new Date('2026-11-11T12:00:00Z')
  const owed: OwedInvoiceRow[] = [
    { invoiceId: 'old', amountDue: 20000, dueDate: '2026-05-10' },
    { invoiceId: 'mid', amountDue: 8900, dueDate: '2026-05-24' },
    { invoiceId: 'next', amountDue: 8900, dueDate: '2026-12-01' },
  ]
  const previous: PreviousBalanceRow[] = [{ studentId: 'stu-1', remaining: 9000 }]

  it('totals what is owed, what is overdue, and how late the oldest is', () => {
    const s = summarizeOwed(owed, previous, {}, NOW)
    expect(s.totalOwed).toBe(46800)
    expect(s.overdueTotal).toBe(28900)
    expect(s.overdueCount).toBe(2)
    expect(s.oldestDaysLate).toBe(185)
    expect(s.previousTotal).toBe(9000)
    expect(s.invoiceCount).toBe(3)
    expect(s.rowCount).toBe(4)
  })

  it('counts what the entered amounts clear, part-pay and leave behind', () => {
    const s = summarizeOwed(
      owed,
      previous,
      { old: '20000', mid: '1100', next: '', [previousBalanceKey('stu-1')]: '' },
      NOW,
    )
    expect(s.paying).toBe(21100)
    expect(s.leftAfter).toBe(25700)
    expect(s.clearedCount).toBe(1)
    expect(s.partCount).toBe(1)
    expect(s.overAllocated).toBe(false)
  })

  it('flags a row paying more than it owes, and leaves nothing negative behind', () => {
    const s = summarizeOwed(owed, previous, { old: '25000' }, NOW)
    expect(s.overAllocated).toBe(true)
    expect(s.leftAfter).toBe(26800)
  })

  it('ignores amounts for rows that are not listed', () => {
    expect(summarizeOwed(owed, [], { stray: '500' }, NOW).paying).toBe(0)
  })
})

describe('allocateOverdue', () => {
  it('fills the overdue invoices in full and leaves everything else empty', () => {
    const NOW = new Date('2026-11-11T12:00:00Z')
    expect(
      allocateOverdue(
        [
          { invoiceId: 'late', amountDue: 1000, dueDate: '2026-01-01' },
          { invoiceId: 'soon', amountDue: 2000, dueDate: '2027-01-01' },
          { invoiceId: 'undated', amountDue: 300 },
        ],
        [{ studentId: 'stu-1', remaining: 900 }],
        NOW,
      ),
    ).toEqual({ late: '1000', soon: '', undated: '', [previousBalanceKey('stu-1')]: '' })
  })
})

describe('daysPastDue and rowStanding', () => {
  it('is zero before the due date and for missing or unreadable dates', () => {
    const now = new Date('2026-11-11T12:00:00Z')
    expect(daysPastDue('2026-11-20', now)).toBe(0)
    expect(daysPastDue(null, now)).toBe(0)
    expect(daysPastDue('not a date', now)).toBe(0)
    expect(daysPastDue('2026-05-24', now)).toBe(171)
  })

  it('names a row by what the amount does to it', () => {
    expect(rowStanding(100, 0)).toBe('none')
    expect(rowStanding(100, 40)).toBe('part')
    expect(rowStanding(100, 100)).toBe('cleared')
    expect(rowStanding(100, 100.5)).toBe('over')
  })
})

describe('sanitizeAmountInput', () => {
  it('keeps digits with at most two decimals, cutting (never rounding) the rest', () => {
    expect(sanitizeAmountInput('1234.567', '')).toBe('1234.56')
    expect(sanitizeAmountInput('1234.5', '')).toBe('1234.5')
    expect(sanitizeAmountInput('1234.', '')).toBe('1234.')
    expect(sanitizeAmountInput('.5', '')).toBe('.5')
    expect(sanitizeAmountInput('46,800', '')).toBe('46800')
    expect(sanitizeAmountInput('', '500')).toBe('')
  })

  it('leaves the field as it was for an exponent, a sign or letters', () => {
    expect(sanitizeAmountInput('1e5', '1')).toBe('1')
    expect(sanitizeAmountInput('-50', '5')).toBe('5')
    expect(sanitizeAmountInput('+50', '5')).toBe('5')
    expect(sanitizeAmountInput('12a', '12')).toBe('12')
    expect(sanitizeAmountInput('1.2.3', '1.2')).toBe('1.2')
  })
})
