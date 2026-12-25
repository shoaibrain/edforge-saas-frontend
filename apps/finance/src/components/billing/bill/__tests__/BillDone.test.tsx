/** The result page calls issued only what was issued (old bug 2: it counted drafts). */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { BillDone } from '../BillDone'
import type { RunOutcome } from '../bill-run'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k) }) }))
afterEach(cleanup)

const outcome = (issued: number): RunOutcome => ({ labels: [{ label: 'Feb', created: 3, skipped: 0, failed: 0, invoiceIds: ['a', 'b', 'c'] }], issued, issueFailed: issued ? [] : ['a', 'b', 'c'] })
const show = (issued: number, issue = true) => render(<BillDone outcome={outcome(issued)} issue={issue} onAnother={vi.fn()} onOpen={vi.fn()} onOpenOne={vi.fn()} />)

describe('BillDone', () => {
  it('says nothing was issued when three drafts were made and none issued', () => {
    show(0)
    expect(screen.getByRole('heading')).toHaveTextContent('bill.done.noneIssued')
  })

  it('counts the issued, not the made', () => {
    show(2)
    expect(screen.getByRole('heading')).toHaveTextContent('bill.done.issuedTitle:{"count":2}')
  })

  it('counts the drafts when only drafts were asked for', () => {
    show(0, false)
    expect(screen.getByRole('heading')).toHaveTextContent('bill.done.draftsTitle:{"count":3}')
  })
})
