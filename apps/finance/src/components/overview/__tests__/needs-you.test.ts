import { describe, it, expect } from 'vitest'
import { phoneNeedsYou } from '../needs-you'

const NO_DRAFTS = { count: 0, amount: 0 }

describe('phoneNeedsYou', () => {
  const aging = (over30: number) => [
    { label: 'Current', minDays: 0, maxDays: 0, count: 300, amount: 900000 },
    { label: '1-30 days', minDays: 1, maxDays: 30, count: 40, amount: 120000 },
    { label: '31-60 days', minDays: 31, maxDays: 60, count: over30, amount: over30 * 3000 },
  ]

  it('puts what is more than 30 days late first, then the drafts, each counted in invoices (board F1)', () => {
    expect(phoneNeedsYou({ agingReport: aging(6), draftTotals: { count: 2, amount: 5600 } })).toEqual([
      { id: 'late30', count: 6 },
      { id: 'drafts', count: 2 },
    ])
  })

  it('never counts the 1 to 30 days bucket as more than 30 days late', () => {
    expect(phoneNeedsYou({ agingReport: aging(0), draftTotals: NO_DRAFTS })).toEqual([])
  })

  it('counts accounts more than 30 days late when the server sends them, not invoices (edforge#1610)', () => {
    const summary = { agingReport: aging(9), draftTotals: NO_DRAFTS, overdueAccounts: { over30: 4, asOf: '2026-11-22' } }
    expect(phoneNeedsYou(summary)).toEqual([{ id: 'late30', count: 4, accounts: true }])
    // Zero accounts late leaves the row out, whatever the invoice buckets say.
    expect(phoneNeedsYou({ ...summary, overdueAccounts: { over30: 0, asOf: '2026-11-22' } })).toEqual([])
  })

  it('ends with the accounts that have an invoice due this week, when the server sends them (edforge#1611)', () => {
    const due = { from: '2026-12-05', to: '2026-12-11', count: 14, accountCount: 12, amount: 96000 }
    expect(phoneNeedsYou({ agingReport: aging(6), draftTotals: { count: 2, amount: 5600 }, agingDueNext7Days: due })).toEqual([
      { id: 'late30', count: 6 },
      { id: 'drafts', count: 2 },
      { id: 'dueWeek', count: 12, accounts: true },
    ])
    expect(phoneNeedsYou({ agingReport: [], draftTotals: NO_DRAFTS, agingDueNext7Days: { ...due, count: 0, accountCount: 0, amount: 0 } })).toEqual([])
  })

  it('leaves out a row with nothing to count, so a quiet school shows no Needs you', () => {
    expect(phoneNeedsYou({ agingReport: [], draftTotals: { count: 3, amount: 8400 } }).map((n) => n.id)).toEqual(['drafts'])
  })
})
