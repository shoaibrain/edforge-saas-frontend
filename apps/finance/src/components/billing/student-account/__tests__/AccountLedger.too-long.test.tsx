/**
 * Sprint 11 Phase 3: the ledger's Download explains a period too long for one
 * statement PDF and offers the shorter presets, both before asking (the loaded
 * statement already has more lines than the cap) and after the server's 422.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import type { AccountStatement, StatementLine } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import type { StatementPeriod } from '../statement-periods'

const h = vi.hoisted(() => {
  class StatementTooLongError extends Error {
    constructor(readonly lineCount: number, readonly maxLines: number) {
      super('too long')
    }
  }
  return {
    statement: { data: undefined as unknown, isLoading: false, isError: false, refetch: vi.fn() },
    download: { mutate: vi.fn(), isPending: false, isError: false, error: null as unknown, variables: undefined as unknown },
    StatementTooLongError,
  }
})

vi.mock('@edforge/finance-services', () => ({
  STATEMENT_PDF_MAX_LINES: 1000,
  StatementTooLongError: h.StatementTooLongError,
  useAccountStatement: () => h.statement,
  useDownloadStatementPdf: () => h.download,
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: unknown }) => <a>{children as never}</a>,
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.lines !== undefined ? `${k}:${o.lines}/${o.max}` : k),
    i18n: { language: 'en' },
  }),
}))

import { AccountLedger } from '../AccountLedger'

const PERIOD = { from: '2026-11-01', to: '2026-11-11' }
const PERIODS: StatementPeriod[] = [
  { key: 'thisMonth', ...PERIOD },
  { key: 'lastMonth', from: '2026-10-01', to: '2026-10-31' },
  { key: 'academicYear', from: '2026-04-14', to: '2026-11-11' },
  { key: 'all', from: '2000-01-01', to: '2026-11-11' },
]

const line = (i: number): StatementLine => ({
  date: '2026-11-05',
  entryId: `e${i}`,
  entryType: 'invoice',
  referenceId: `inv-${i}`,
  description: 'entry',
  debit: 100,
  credit: 0,
  balance: 100 * (i + 1),
})

const statementOf = (lines: number): AccountStatement => ({
  accountId: 'acc-1',
  studentId: 'stu-1',
  schoolId: 's-1',
  studentName: 'Aarav',
  currency: 'NPR',
  periodFrom: PERIOD.from,
  periodTo: PERIOD.to,
  previousBalance: 0,
  lines: Array.from({ length: lines }, (_, i) => line(i)),
  periodCharges: 100 * lines,
  periodPayments: 0,
  closingBalance: 100 * lines,
  truncated: false,
  generatedAt: '2026-11-11T00:00:00Z',
})

const settings = { currency: 'NPR', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', enableDualDateDisplay: false, locale: 'en-US' } as unknown as ResolvedSettings

function renderLedger(onPeriodKeyChange = vi.fn()) {
  render(
    <AccountLedger
      schoolId="s-1"
      accountId="acc-1"
      studentName="Aarav"
      periods={PERIODS}
      periodKey="thisMonth"
      period={PERIOD}
      onPeriodKeyChange={onPeriodKeyChange}
      onCustomChange={vi.fn()}
      today="2026-11-11"
      settings={settings}
      format={(n) => `Rs${n}`}
    />,
  )
  return onPeriodKeyChange
}

const downloadButton = () => screen.getByRole('button', { name: /studentAccount.ledger.download/ })

beforeEach(() => {
  h.statement = { data: undefined, isLoading: false, isError: false, refetch: vi.fn() }
  h.download = { mutate: vi.fn(), isPending: false, isError: false, error: null, variables: undefined }
})
afterEach(cleanup)

describe('AccountLedger — a period too long for one PDF', () => {
  it('warns before downloading and offers the other presets, not All', () => {
    h.statement.data = statementOf(1001)
    const onPeriodKeyChange = renderLedger()

    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('studentAccount.statement.tooLong:1001/1000')
    const offered = within(alert).getAllByRole('button').map((b) => b.textContent)
    expect(offered).toEqual(['studentAccount.statementPicker.chips.lastMonth', 'studentAccount.statementPicker.chips.academicYear'])
    expect(downloadButton().getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(downloadButton())
    expect(h.download.mutate).not.toHaveBeenCalled()

    fireEvent.click(within(alert).getByRole('button', { name: 'studentAccount.statementPicker.chips.lastMonth' }))
    expect(onPeriodKeyChange).toHaveBeenCalledWith('lastMonth')
  })

  it('downloads a period at the cap without a warning', () => {
    h.statement.data = statementOf(1000)
    renderLedger()
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(downloadButton())
    expect(h.download.mutate).toHaveBeenCalledWith(
      { schoolId: 's-1', accountId: 'acc-1', ...PERIOD, studentName: 'Aarav' },
    )
  })

  it("explains the server's 422 for the period on screen", () => {
    h.statement.data = statementOf(3)
    h.download = { ...h.download, isError: true, error: new h.StatementTooLongError(1240, 1000), variables: { ...PERIOD } }
    renderLedger()
    expect(screen.getByRole('alert').textContent).toContain('studentAccount.statement.tooLong:1240/1000')
  })

  it('forgets a refusal once a different period is on screen', () => {
    h.statement.data = statementOf(3)
    h.download = { ...h.download, isError: true, error: new h.StatementTooLongError(1240, 1000), variables: { from: '2000-01-01', to: '2026-11-11' } }
    renderLedger()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
