/** FIN-6.6: a previous balance's statement line carries its as-of day (FIN-6.4). */
import { describe, it, expect } from 'vitest'
import type { StatementLine } from '@edforge/types'
import { ledgerRows } from '../ledger-rows'

const line = (over: Partial<StatementLine>): StatementLine =>
  ({ date: '2026-06-01', entryType: 'opening_balance', referenceId: 'OPENING#acct-1', description: 'Previous balance', debit: 2000, credit: 0, balance: 2000, ...over }) as StatementLine

describe('ledgerRows effectiveDate', () => {
  it('keeps effectiveDate on previous-balance rows and their revisions only', () => {
    const rows = ledgerRows([
      line({ effectiveDate: '2026-04-01' }),
      line({ entryType: 'adjustment', debit: -200, balance: 1800, date: '2026-06-02', effectiveDate: '2026-04-01' }),
      line({ entryType: 'invoice', referenceId: 'inv-1', debit: 1000, balance: 2800, date: '2026-06-03', effectiveDate: '2026-04-01' }),
    ])
    expect(rows.map((r) => [r.kind, r.effectiveDate])).toEqual([
      ['invoice', undefined],
      ['previousChanged', '2026-04-01'],
      ['previous', '2026-04-01'],
    ])
  })
})
