/**
 * What kind of line a statement line is. The ledger writes a reversal as a
 * negative amount on the side it reverses, so an `adjustment` is told apart
 * by where its sign falls (the write sites in the finance service): a
 * negative credit reverses a payment (`referenceId` = the payment), a negative
 * debit reduces an invoice (`referenceId` = the invoice), and a `referenceId`
 * of `OPENING#…` changes the previous balance.
 */

import type { StatementLine } from '@edforge/types'

export type LedgerKind =
  | 'invoice'
  | 'payment'
  | 'refund'
  | 'void'
  | 'writeOff'
  | 'cancelled'
  | 'previous'
  | 'previousChanged'
  | 'adjustment'

export function kindOf(line: StatementLine): LedgerKind {
  switch (line.entryType) {
    case 'invoice':
      return 'invoice'
    case 'payment':
      return 'payment'
    case 'refund':
      return 'refund'
    case 'write_off':
      return 'writeOff'
    // A counter discount given with a payment (#1484): money off, not money received.
    case 'discount':
      return 'adjustment'
    case 'opening_balance':
      return 'previous'
    case 'adjustment':
      if (line.referenceId.startsWith('OPENING#')) return 'previousChanged'
      if (line.credit < 0) return 'void'
      if (line.debit < 0) return 'cancelled'
      return 'adjustment'
    default:
      return 'adjustment'
  }
}
