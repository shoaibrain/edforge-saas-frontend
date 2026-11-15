/**
 * FIN-AG.11: one card per agreement on the student's account, figures from
 * the server, a link to the agreement, and nothing when there is none.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

const h = vi.hoisted(() => ({ data: undefined as unknown }))

vi.mock('@edforge/finance-services', () => ({
  useStudentAgreementSummary: () => ({ data: h.data }),
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, className }: { children: React.ReactNode; to: string; params?: { agreementId?: string }; className?: string }) => (
    <a className={className} href={String(to).replace('$agreementId', params?.agreementId ?? '')}>{children}</a>
  ),
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o?.version !== undefined ? `${k}|${o.version}` : o?.from !== undefined ? `${o.from} – ${o.to}` : k,
  }),
  i18n: { t: (k: string) => k },
}))

import { AccountAgreementCard } from '../AccountAgreementCard'

const settings = {
  currency: 'NPR', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', locale: 'en-US', timezone: 'Asia/Kathmandu',
} as never
const format = (n: number) => `Rs ${n}`

afterEach(() => {
  cleanup()
  h.data = undefined
})

describe('AccountAgreementCard', () => {
  it('renders nothing when the student has no agreement', () => {
    h.data = { items: [] }
    const { container } = render(<AccountAgreementCard schoolId="s" studentId="stu-1" settings={settings} format={format} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing while the summary is absent', () => {
    const { container } = render(<AccountAgreementCard schoolId="s" studentId="stu-1" settings={settings} format={format} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows terms, AD and BS dates, figures, the caption and the link', () => {
    h.data = {
      items: [{
        agreementId: 'agr-1', title: 'Sharma family', status: 'active', termsVersion: 2,
        effectiveFrom: '2026-04-14', effectiveTo: '2027-04-13', coveredFeeTypes: ['tuition'],
        allocation: 12000, billed: 4000, notYetBilled: 8000,
      }],
    }
    render(<AccountAgreementCard schoolId="s" studentId="stu-1" settings={settings} format={format} />)
    expect(screen.getByRole('link', { name: 'Sharma family' })).toHaveAttribute('href', '/agreements/agr-1')
    expect(screen.getByText('agreement.termsVersion|2')).toBeInTheDocument()
    expect(screen.getByText(/2026-04-14 \(BS: 2083/)).toBeInTheDocument()
    expect(screen.getByText('Rs 12000')).toBeInTheDocument()
    expect(screen.getByText('Rs 4000')).toBeInTheDocument()
    expect(screen.getByText('Rs 8000')).toBeInTheDocument()
    expect(screen.getByText('studentAccount.agreement.notACharge')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'studentAccount.agreement.open' })).toHaveAttribute('href', '/agreements/agr-1')
  })
})
