import { describe, it, expect } from 'vitest'
import type { StatementLine } from '@edforge/types'
import { kindOf, ledgerFigures, ledgerRows, rowsByDay } from '../ledger-rows'

function line(overrides: Partial<StatementLine>): StatementLine {
  return {
    date: '2026-11-12',
    entryType: 'invoice',
    referenceId: 'ref',
    description: 'entry',
    debit: 0,
    credit: 0,
    balance: 0,
    ...overrides,
  }
}

// In write order, as the backend lists them; shaped like a pilot account's real entries.
const LINES: StatementLine[] = [
  line({ entryId: 'e1', date: '2026-11-11', entryType: 'payment', referenceId: 'pay-74', description: 'Payment RCP-0074 via cheque → invoice INV-0029', credit: 1500, balance: 37898, createdAt: 'a' }),
  line({ entryId: 'e2', date: '2026-11-11', entryType: 'adjustment', referenceId: 'pay-74', description: 'Payment RCP-0074 voided: test → invoice INV-0029', credit: -1500, balance: 39398, createdAt: 'b' }),
  line({ entryId: 'e3', entryType: 'payment', referenceId: 'pay-81', description: 'Payment RCP-0081 via cash → invoice INV-0083', credit: 1500, balance: 37898, createdAt: 'c' }),
  line({ entryId: 'e4', entryType: 'payment', referenceId: 'pay-81', description: 'Payment RCP-0081 via cash → invoice INV-0029', credit: 500, balance: 37398, createdAt: 'c' }),
  line({ entryId: 'e5', entryType: 'invoice', referenceId: 'inv-84', description: 'Invoice INV-0084 issued', debit: 1500, balance: 38898, createdAt: 'd' }),
  line({ entryId: 'e6', entryType: 'write_off', referenceId: 'inv-84', description: 'Invoice INV-0084 written off', debit: -1500, balance: 37398, createdAt: 'e' }),
  line({ entryId: 'e7', entryType: 'refund', referenceId: 'refund-9', description: 'Refund for payment RCP-0085', credit: -1000, balance: 38398, createdAt: 'f' }),
  line({ entryId: 'e8', entryType: 'adjustment', referenceId: 'OPENING#acc', description: 'Previous balance revised', debit: 500, balance: 38898, createdAt: 'g' }),
]

describe('ledger rows', () => {
  it('tells adjustments apart by where the sign falls', () => {
    expect(LINES.map(kindOf)).toEqual([
      'payment', 'void', 'payment', 'payment', 'invoice', 'writeOff', 'refund', 'previousChanged',
    ])
    expect(kindOf(line({ entryType: 'adjustment', referenceId: 'inv-9', debit: -2000 }))).toBe('cancelled')
  })

  it('lists newest first, one signed amount each, and merges one payment spread over invoices', () => {
    const rows = ledgerRows(LINES)
    expect(rows.map((r) => [r.kind, r.amount, r.balance])).toEqual([
      ['previousChanged', 500, 38898],
      ['refund', 1000, 38398],
      ['writeOff', -1500, 37398],
      ['invoice', 1500, 38898],
      ['payment', -2000, 37398],
      ['void', 1500, 39398],
      ['payment', -1500, 37898],
    ])
    expect(rows[4].descriptions).toHaveLength(2)
  })

  it('links only where the reference is certain', () => {
    const rows = ledgerRows(LINES)
    const linkOf = (kind: string) => rows.find((r) => r.kind === kind)?.link
    expect(linkOf('invoice')).toEqual({ to: 'invoice', id: 'inv-84' })
    expect(linkOf('writeOff')).toEqual({ to: 'invoice', id: 'inv-84' })
    expect(linkOf('payment')).toEqual({ to: 'payment', id: 'pay-81' })
    expect(linkOf('void')).toEqual({ to: 'payment', id: 'pay-74' })
    expect(linkOf('refund')).toBeUndefined()
    expect(linkOf('previousChanged')).toBeUndefined()
  })

  it('adds the period up by kind, so brought forward plus the figures is the balance', () => {
    const figures = ledgerFigures(LINES)
    expect(figures).toEqual({ charges: 1500, payments: 3500, refunds: 2500, adjustments: -1000 })
    const broughtForward = 39398
    expect(broughtForward + figures.charges - figures.payments + figures.refunds + figures.adjustments).toBe(38898)
  })

  it('groups rows by the day they were recorded', () => {
    expect(rowsByDay(ledgerRows(LINES)).map((d) => [d.date, d.rows.length])).toEqual([
      ['2026-11-12', 5],
      ['2026-11-11', 2],
    ])
  })
})
