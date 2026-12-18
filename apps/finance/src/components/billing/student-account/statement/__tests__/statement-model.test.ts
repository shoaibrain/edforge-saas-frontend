import { describe, expect, it } from 'vitest'
import type { StatementLine } from '@edforge/types'
import type { OwedItem } from '../../account-figures'
import { dayMonth, owedSplit, statementRows, yearTotals } from '../statement-model'

function line(o: Partial<StatementLine>): StatementLine {
  return { date: '2026-10-18', entryType: 'invoice', referenceId: 'ref', description: 'entry', debit: 0, credit: 0, balance: 0, ...o }
}

// Aarav's year as the approved screen draws it: 5,500 − 3,500 + 4,300 − 4,300 + 4,300 = 6,300.
const AARAV: StatementLine[] = [
  line({ date: '2026-10-18', referenceId: 'inv-412', description: 'Kartik tuition, transport, exam fee', debit: 5500, balance: 5500 }),
  line({ date: '2026-10-22', entryType: 'payment', referenceId: 'pay-864', description: 'Paid in cash', credit: 3500, balance: 2000 }),
  line({ date: '2026-11-17', referenceId: 'inv-488', description: 'Mangsir tuition, transport', debit: 4300, balance: 6300 }),
  // One payment spread over two invoices writes two entries: one row.
  line({ date: '2026-12-08', entryType: 'payment', referenceId: 'pay-1104', description: 'Paid by Khalti', credit: 3000, balance: 3300 }),
  line({ date: '2026-12-08', entryType: 'payment', referenceId: 'pay-1104', description: 'Paid by Khalti', credit: 1300, balance: 2000 }),
  line({ date: '2026-12-16', referenceId: 'inv-533', description: 'Poush tuition, transport', debit: 4300, balance: 6300 }),
]

describe('statementRows', () => {
  it('puts each line under Charged or Paid with the balance after it, and ends on the balance', () => {
    const rows = statementRows(AARAV)
    expect(rows.map((r) => [r.charged, r.paid, r.balance])).toEqual([
      [5500, 0, 5500],
      [0, 3500, 2000],
      [4300, 0, 6300],
      [0, 4300, 2000],
      [4300, 0, 6300],
    ])
    expect(rows.at(-1)!.balance).toBe(6300)
    expect(rows[0].link).toEqual({ to: 'invoice', id: 'inv-412' })
    expect(rows[1].link).toEqual({ to: 'payment', id: 'pay-864' })
    expect(rows[3].what).toBe('Paid by Khalti')
  })

  it('draws a credit note, a discount or a write-off as credited, and a refund or a void as charged back', () => {
    const rows = statementRows([
      line({ referenceId: 'inv-1', debit: 4300, balance: 4300 }),
      line({ entryType: 'adjustment', referenceId: 'cn-31', description: 'Credit note', credit: 350, balance: 3950 }),
      line({ entryType: 'discount', referenceId: 'pay-2', description: 'Counter discount', credit: 50, balance: 3900 }),
      line({ entryType: 'payment', referenceId: 'pay-3', credit: 1000, balance: 2900 }),
      line({ entryType: 'adjustment', referenceId: 'pay-3', description: 'Payment voided', credit: -1000, balance: 3900 }),
      line({ entryType: 'payment', referenceId: 'pay-4', credit: 900, balance: 3000 }),
      line({ entryType: 'refund', referenceId: 'refund-4', description: 'Refund', credit: -400, balance: 3400 }),
      line({ entryType: 'write_off', referenceId: 'inv-1', description: 'Written off', debit: -400, balance: 3000 }),
    ])
    expect(rows.map((r) => [r.kind, r.charged, r.paid, r.credit])).toEqual([
      ['invoice', 4300, 0, false],
      ['adjustment', 0, 350, true],
      ['adjustment', 0, 50, true],
      ['payment', 0, 1000, false],
      ['void', 1000, 0, false],
      ['payment', 0, 900, false],
      ['refund', 400, 0, false],
      ['writeOff', 0, 400, true],
    ])
    const totals = yearTotals(rows)
    // Paid is money kept: 1,000 + 900 received, 1,000 voided and 400 refunded.
    expect(totals).toEqual({ billed: 4300, paid: 500, credited: 800 })
    // The three figures add up to the change in balance.
    expect(totals.billed - totals.paid - totals.credited).toBe(3000)
  })

  it('totals Aarav’s year as the screen does: billed 14,100, paid 7,800, owes 6,300', () => {
    const totals = yearTotals(statementRows(AARAV))
    expect(totals).toEqual({ billed: 14100, paid: 7800, credited: 0 })
    expect(totals.billed - totals.paid).toBe(6300)
  })

  it('keeps paisa exact', () => {
    const rows = statementRows([
      line({ referenceId: 'inv-1', debit: 100.1, balance: 100.1 }),
      line({ entryType: 'payment', referenceId: 'p', credit: 0.1, balance: 100 }),
      line({ entryType: 'payment', referenceId: 'p', credit: 0.2, balance: 99.8 }),
    ])
    expect(rows[1].paid).toBe(0.3)
    expect(yearTotals(rows)).toEqual({ billed: 100.1, paid: 0.3, credited: 0 })
  })
})

function owed(o: Partial<OwedItem>): OwedItem {
  return { key: 'k', kind: 'invoice', label: '', dueDate: null, amountDue: 0, total: 0, state: 'due', daysLate: 0, ...o }
}

describe('owedSplit', () => {
  it('splits what is late from what is not due yet, never mixing them', () => {
    expect(
      owedSplit([
        owed({ key: 'a', amountDue: 2000, state: 'late', daysLate: 45, dueDate: '2026-11-02' }),
        owed({ key: 'b', amountDue: 4300, state: 'due', dueDate: '2026-12-31' }),
      ]),
    ).toEqual({ late: 2000, lateDays: 45, notDue: 4300, nextDue: '2026-12-31' })
  })

  it('counts previous dues as late and names the first due day of what is not due', () => {
    expect(
      owedSplit([
        owed({ key: 'previous-balance', kind: 'previous', amountDue: 1200 }),
        owed({ key: 'a', amountDue: 500, state: 'part', dueDate: '2027-01-20' }),
        owed({ key: 'b', amountDue: 700, state: 'due', dueDate: '2027-01-10' }),
      ]),
    ).toEqual({ late: 1200, lateDays: 0, notDue: 1200, nextDue: '2027-01-10' })
  })

  it('is all zero with nothing owed', () => {
    expect(owedSplit([])).toEqual({ late: 0, lateDays: 0, notDue: 0, nextDue: null })
  })
})

describe('dayMonth', () => {
  it('reads the BS day without its year, and the AD day under it', () => {
    expect(dayMonth('2026-10-18', 'bs', 'en')).toBe('1 Kartik')
    expect(dayMonth('2026-10-18', 'ad', 'en')).toBe('18 October')
  })
})
