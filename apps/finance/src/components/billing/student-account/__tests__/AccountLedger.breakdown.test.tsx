/**
 * FIN-8.13: the ledger panel shows the statement's own breakdown (gross
 * charges, adjustments, write-offs, gross receipts, voids, refunds, credit
 * adjustments) and falls back to summing the lines on an older API.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import type { AccountStatement, StatementLine } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { statementBreakdown } from '../ledger-rows'

const h = vi.hoisted(() => ({
  statement: { data: undefined as unknown, isLoading: false, isError: false, refetch: vi.fn() },
}))

vi.mock('@edforge/finance-services', () => ({
  useAccountStatement: () => h.statement,
  useDownloadStatementPdf: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  STATEMENT_PDF_MAX_LINES: 1000,
  StatementTooLongError: class extends Error {},
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: unknown }) => <a>{children as never}</a>,
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.amount !== undefined ? `${k}:${o.amount}` : k),
    i18n: { language: 'en' },
  }),
}))

import { AccountLedger } from '../AccountLedger'

const line = (o: Partial<StatementLine>): StatementLine => ({
  date: '2026-11-05',
  entryType: 'invoice',
  referenceId: 'ref',
  description: 'entry',
  debit: 0,
  credit: 0,
  balance: 0,
  ...o,
})

const LINES: StatementLine[] = [
  line({ entryId: 'e1', entryType: 'invoice', referenceId: 'inv-1', debit: 10000, balance: 10000 }),
  line({ entryId: 'e2', entryType: 'write_off', referenceId: 'inv-1', debit: -1000, balance: 9000 }),
  line({ entryId: 'e3', entryType: 'payment', referenceId: 'pay-1', credit: 4000, balance: 5000 }),
  line({ entryId: 'e4', entryType: 'adjustment', referenceId: 'pay-1', credit: -4000, balance: 9000 }),
  line({ entryId: 'e5', entryType: 'payment', referenceId: 'pay-2', credit: 3000, balance: 6000 }),
  line({ entryId: 'e6', entryType: 'refund', referenceId: 'ref-1', credit: -500, balance: 6500 }),
]

const BASE: AccountStatement = {
  accountId: 'acc-1',
  studentId: 'stu-1',
  schoolId: 's-1',
  studentName: 'Aarav',
  currency: 'NPR',
  periodFrom: '2026-11-01',
  periodTo: '2026-11-11',
  previousBalance: 0,
  lines: LINES,
  periodCharges: 8500,
  periodPayments: 2700,
  closingBalance: 5800,
  truncated: false,
  generatedAt: '2026-11-11T00:00:00Z',
}

const SERVER: AccountStatement = {
  ...BASE,
  grossCharges: 10000,
  adjustments: -500,
  writeOffs: -1000,
  grossReceipts: 7000,
  creditAdjustments: 200,
  voids: -4000,
  refunds: -500,
}

const settings = { currency: 'NPR', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', enableDualDateDisplay: false, locale: 'en-US' } as unknown as ResolvedSettings

function renderLedger() {
  return render(
    <AccountLedger
      schoolId="s-1"
      accountId="acc-1"
      studentName="Aarav"
      periods={[]}
      periodKey="custom"
      period={{ from: '2026-11-01', to: '2026-11-11' }}
      onPeriodKeyChange={vi.fn()}
      onCustomChange={vi.fn()}
      today="2026-11-11"
      settings={settings}
      format={(n) => `Rs${n}`}
    />,
  )
}

beforeEach(() => {
  h.statement = { data: undefined, isLoading: false, isError: false, refetch: vi.fn() }
})
afterEach(cleanup)

describe('statementBreakdown', () => {
  it('takes the server fields and period totals; credit adjustments default to 0', () => {
    expect(statementBreakdown(SERVER)).toEqual({
      charges: 8500,
      payments: 2700,
      grossCharges: 10000,
      adjustments: -500,
      writeOffs: -1000,
      grossReceipts: 7000,
      creditAdjustments: 200,
      voids: -4000,
      refunds: -500,
    })
    const { creditAdjustments: _c, ...withoutCredit } = SERVER
    expect(statementBreakdown(withoutCredit)?.creditAdjustments).toBe(0)
  })

  it('is null on an older API (any core field missing or not a number)', () => {
    expect(statementBreakdown(BASE)).toBeNull()
    expect(statementBreakdown({ ...SERVER, voids: undefined })).toBeNull()
    expect(statementBreakdown({ ...SERVER, refunds: '0' as unknown as number })).toBeNull()
  })
})

describe('AccountLedger breakdown (FIN-8.13)', () => {
  it('shows the server breakdown and the server period totals', () => {
    h.statement.data = SERVER
    renderLedger()
    const figures = screen.getByRole('group', { name: 'studentAccount.ledger.figures' })
    expect(figures.textContent).toContain('Rs8500')
    expect(figures.textContent).toContain('Rs2700')
    expect(figures.textContent).not.toContain('afterTakenOff')

    const b = within(screen.getByTestId('ledger-breakdown'))
    expect(b.getByText('studentAccount.ledger.breakdown.grossCharges').parentElement?.textContent).toContain('Rs10000')
    expect(b.getByText('studentAccount.ledger.breakdown.adjustments').parentElement?.textContent).toContain('−Rs500')
    expect(b.getByText('studentAccount.ledger.breakdown.writeOffs').parentElement?.textContent).toContain('−Rs1000')
    expect(b.getByText('studentAccount.ledger.breakdown.grossReceipts').parentElement?.textContent).toContain('Rs7000')
    expect(b.getByText('studentAccount.ledger.breakdown.voids').parentElement?.textContent).toContain('−Rs4000')
    expect(b.getByText('studentAccount.ledger.breakdown.refunds').parentElement?.textContent).toContain('−Rs500')
    const credit = screen.getByTestId('ledger-credit-adjustments')
    expect(credit.textContent).toContain('studentAccount.ledger.breakdown.creditAdjustments')
    expect(credit.textContent).toContain('Rs200')
  })

  it('zero buckets print without a sign, and no credit-adjustment line when there is none', () => {
    h.statement.data = { ...SERVER, adjustments: 0, writeOffs: 0, voids: 0, refunds: 0, creditAdjustments: undefined }
    renderLedger()
    const b = within(screen.getByTestId('ledger-breakdown'))
    expect(b.getByText('studentAccount.ledger.breakdown.voids').parentElement?.textContent).toContain('Rs0')
    expect(b.getByText('studentAccount.ledger.breakdown.voids').parentElement?.textContent).not.toContain('−')
    expect(screen.queryByTestId('ledger-credit-adjustments')).toBeNull()
  })

  it('an older API without the fields falls back to the line sums', () => {
    h.statement.data = BASE
    renderLedger()
    expect(screen.queryByTestId('ledger-breakdown')).toBeNull()
    const figures = screen.getByRole('group', { name: 'studentAccount.ledger.figures' })
    // Σ debits = 9000; Σ credits = 2500 (from the lines, not the totals).
    expect(figures.textContent).toContain('Rs9000')
    expect(figures.textContent).toContain('studentAccount.ledger.afterTakenOff:Rs1000')
    expect(figures.textContent).toContain('studentAccount.ledger.afterReturned:Rs4500')
  })

  it('still renders loading and error states', () => {
    h.statement = { data: undefined, isLoading: true, isError: false, refetch: vi.fn() }
    const { unmount } = renderLedger()
    expect(screen.queryByTestId('ledger-breakdown')).toBeNull()
    unmount()
    h.statement = { data: undefined, isLoading: false, isError: true, refetch: vi.fn() }
    renderLedger()
    expect(screen.getByRole('alert').textContent).toContain('studentAccount.ledger.loadFailed')
  })
})
