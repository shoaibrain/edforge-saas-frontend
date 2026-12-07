/**
 * The family card on an account page tolerates a summary that came back
 * without its members or totals: it shows nothing, or no total, instead of
 * crashing the whole account page.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { FamilySummaryResponse } from '@edforge/types'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, className }: { children: React.ReactNode; className?: string }) => <a className={className}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name ? `${k}|${o.name}` : k) }),
}))

import { AccountFamily } from '../AccountFamily'

const money = (n: number) => `NPR ${n}`
const full = {
  familyId: 'fam-1',
  familyName: 'Sharma',
  members: [
    { studentId: 'stu-a', studentName: 'Aarav Sharma', balance: 5000 },
    { studentId: 'stu-b', studentName: 'Bhavna Sharma', balance: 0 },
  ],
  totals: { balance: 5000 },
} as unknown as FamilySummaryResponse

afterEach(cleanup)

describe('AccountFamily', () => {
  it('lists the family and its total', () => {
    render(<AccountFamily summary={full} studentId="stu-a" money={money} />)
    expect(screen.getByText('accountPage.family.title|Sharma')).toBeInTheDocument()
    expect(screen.getAllByText('NPR 5000')).toHaveLength(2)
  })

  it('leaves the total out when the summary has no totals, instead of throwing or showing 0', () => {
    const { totals: _t, ...noTotals } = full as unknown as Record<string, unknown>
    render(<AccountFamily summary={noTotals as unknown as FamilySummaryResponse} studentId="stu-a" money={money} />)
    expect(screen.getAllByText('NPR 5000')).toHaveLength(1)
    expect(screen.queryByText('NPR 0')).not.toBeInTheDocument()
  })

  it('renders nothing when the reply has no members', () => {
    const { container } = render(<AccountFamily summary={{ items: [] } as unknown as FamilySummaryResponse} studentId="stu-a" money={money} />)
    expect(container).toBeEmptyDOMElement()
  })
})
