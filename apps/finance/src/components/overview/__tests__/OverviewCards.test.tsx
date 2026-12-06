/**
 * Needs you on the desktop (S4-06): the summary's lines, each opening the page
 * that lists them. Counted accounts open Accounts; counted invoices open
 * Invoices on their chip, in the year shown.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search }: { children: ReactNode; to: string; search?: Record<string, unknown> }) => (
    <a href={to} data-search={JSON.stringify(search ?? {})}>{children}</a>
  ),
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

import { encodeFilters } from '@edforge/ui'
import { NeedsYou } from '../OverviewCards'

afterEach(cleanup)

describe('NeedsYou', () => {
  it('counted accounts open Accounts', () => {
    render(<NeedsYou needs={[{ id: 'late30', count: 4, accounts: true }, { id: 'dueWeek', count: 2, accounts: true }]} loading={false} />)
    expect(screen.getByRole('link', { name: /overviewPage\.portrait\.late30Accounts:\{"count":4\}/ })).toHaveAttribute('href', '/accounts')
    expect(screen.getByRole('link', { name: /overviewPage\.portrait\.dueWeekAccounts:\{"count":2\}/ })).toHaveAttribute('href', '/accounts')
  })

  it('counted invoices open Invoices on their chip in the year shown', () => {
    render(<NeedsYou needs={[{ id: 'late30', count: 6 }, { id: 'drafts', count: 2 }]} year="y-2083" loading={false} />)
    const late = screen.getByRole('link', { name: /overviewPage\.portrait\.late30:\{"count":6\}/ })
    expect(late).toHaveAttribute('href', '/invoices')
    expect(JSON.parse(late.getAttribute('data-search') ?? '{}')).toEqual({ year: 'y-2083', filters: encodeFilters({ status: ['over30'] }) })
    const drafts = screen.getByRole('link', { name: /overviewPage\.portrait\.drafts:\{"count":2\}/ })
    expect(JSON.parse(drafts.getAttribute('data-search') ?? '{}')).toEqual({ year: 'y-2083', filters: encodeFilters({ status: ['draft'] }) })
  })

  it('says when nothing needs the school', () => {
    render(<NeedsYou needs={[]} loading={false} />)
    expect(screen.getByText('overviewPage.needs.none')).toBeInTheDocument()
  })
})
