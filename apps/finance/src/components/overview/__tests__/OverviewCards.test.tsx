/**
 * Needs you: the "billed twice" row opens Review repeats for the year on the
 * Overview, where each student's copies are laid out and can be cancelled.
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
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))

import { NeedsYou } from '../OverviewCards'

afterEach(cleanup)

describe('NeedsYou', () => {
  it('the billed-twice row links to Review repeats for the year shown', () => {
    render(<NeedsYou needs={[{ id: 'twice', count: 2, money: 8000, extra: { yearId: 'y-2083' } }]} money={(n) => `Rs ${n}`} loading={false} />)
    const link = screen.getByRole('link', { name: 'overviewPage.needs.twice.go' })
    expect(link).toHaveAttribute('href', '/invoices/repeats')
    expect(JSON.parse(link.getAttribute('data-search') ?? '{}')).toEqual({ year: 'y-2083' })
  })

  it('without a year it opens Review repeats on the current year', () => {
    render(<NeedsYou needs={[{ id: 'twice', count: 1, money: 0 }]} money={(n) => `Rs ${n}`} loading={false} />)
    const link = screen.getByRole('link', { name: 'overviewPage.needs.twice.go' })
    expect(link).toHaveAttribute('href', '/invoices/repeats')
    expect(JSON.parse(link.getAttribute('data-search') ?? '{}')).toEqual({})
  })
})
