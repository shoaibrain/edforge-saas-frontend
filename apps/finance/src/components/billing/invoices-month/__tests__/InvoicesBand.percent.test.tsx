/**
 * Invoices' band caption (#976 QA P2): the share of the year's billing
 * collected is one decimal in the UI language's digits — "2.7%", "२.७%" —
 * never the raw ratio ("2.6588091066539143%").
 */
import { describe, it, expect, vi, afterEach, afterAll } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import type { OwedSummary } from '@edforge/finance-services'
import { percentLabel } from '../../../../lib/finance'

vi.mock('../../../shared', () => ({ ActionsMenu: () => null }))
vi.mock('@edforge/ui', async (original) => ({
  ...(await original<object>()),
  YearChip: () => null,
  PulseBand: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

import { InvoicesBand } from '../InvoicesBand'

const billed = 9_403_000
const collected = 250_000 // 2.6587259...% of billed
const owed: OwedSummary = {
  ok: true,
  owed: billed - collected,
  notDue: { amount: billed - collected, invoices: 40 },
  late: { amount: 0, invoices: 0 },
  lateAges: { '1-30': { amount: 0, invoices: 0 }, '31-60': { amount: 0, invoices: 0 }, '60+': { amount: 0, invoices: 0 } },
  notDueSplit: null,
  previousDues: null,
  paidSoFar: { collected, billed, rate: (collected / billed) * 100 },
}

function renderBand() {
  return render(
    <InvoicesBand
      owed={owed}
      drafts={0}
      months={null}
      years={[]}
      yearId="y-1"
      yearName="2083"
      onYear={vi.fn()}
      by="due"
      onBy={vi.fn()}
      currentMonthKey="2083-08"
      search={{}}
      onMonth={vi.fn()}
      onLate={vi.fn()}
      onFlag={vi.fn()}
      money={(n) => `NPR ${n}`}
      short={(n) => `NPR ${n}`}
      onMonthReport={vi.fn()}
    />,
  )
}

afterEach(cleanup)
afterAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('percentLabel', () => {
  it('gives one decimal, rounded, in the UI language digits', () => {
    expect(percentLabel(2.6588091066539143, 'en')).toBe('2.7')
    expect(percentLabel(2.65, 'en')).toBe('2.7')
    expect(percentLabel(100, 'en')).toBe('100.0')
    expect(percentLabel(2.6588091066539143, 'ne')).toBe('२.७')
  })
})

describe('InvoicesBand: collected caption', () => {
  it('reads "2.7% of the year\'s billing collected" in English', async () => {
    await initI18n().changeLanguage('en')
    renderBand()
    expect(screen.getByText("2.7% of the year's billing collected")).toBeInTheDocument()
    expect(screen.queryByText(/2\.658/)).toBeNull()
  })

  it('uses Nepali digits under ne', async () => {
    await initI18n().changeLanguage('ne')
    renderBand()
    expect(screen.getByText(/२\.७%/)).toBeInTheDocument()
    expect(screen.queryByText(/2\.6|2\.7/)).toBeNull()
  })
})
