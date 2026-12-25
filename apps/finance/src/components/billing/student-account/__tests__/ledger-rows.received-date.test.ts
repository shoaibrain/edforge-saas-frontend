import { describe, expect, it } from 'vitest'
import type { StatementLine } from '@edforge/types'
import { ledgerRows } from '../ledger-rows'

const line = (extra: Record<string, unknown> = {}) =>
  ({ entryId: 'e1', date: '2027-01-04', entryType: 'payment', referenceId: 'pay-1', description: 'Payment', debit: 0, credit: 500, balance: 0, ...extra }) as StatementLine

describe('the day a payment was received', () => {
  it('is kept when the money came in before the day it was recorded', () => {
    expect(ledgerRows([line({ receivedDate: '2026-12-29' })])[0].receivedDate).toBe('2026-12-29')
  })
  it('is left out when the server sends none or the same day', () => {
    expect(ledgerRows([line()])[0].receivedDate).toBeUndefined()
    expect(ledgerRows([line({ receivedDate: '2027-01-04' })])[0].receivedDate).toBeUndefined()
  })
})
