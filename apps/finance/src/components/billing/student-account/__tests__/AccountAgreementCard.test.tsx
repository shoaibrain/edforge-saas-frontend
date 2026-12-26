/**
 * FIN-AG.11: one card per agreement on the student's account, figures from
 * the server, a link to the agreement, and nothing when there is none.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

const h = vi.hoisted(() => ({ data: undefined as unknown, error: null as unknown, paused: false, refetch: vi.fn() }))

vi.mock('@edforge/finance-services', () => ({
  useStudentAgreementSummary: () => ({ data: h.data, error: h.error, isError: !!h.error, fetchStatus: h.paused ? 'paused' : 'idle', refetch: h.refetch }),
}))
vi.mock('@edforge/api-client/errors', () => ({
  readApiError: (e: { status?: number }) => ({ status: e.status }),
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search, className }: { children: React.ReactNode; to: string; params?: { agreementId?: string }; search?: Record<string, string>; className?: string }) => (
    <a
      className={className}
      href={String(to).replace('$agreementId', params?.agreementId ?? '') + (search ? `?${new URLSearchParams(search)}` : '')}
    >
      {children}
    </a>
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
  Object.assign(h, { data: undefined, error: null, paused: false })
  h.refetch.mockReset()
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

  it.each([['the read fails', { error: { status: 500 } }], ['the read waits offline', { paused: true }]])('says so and offers to try again when %s', (_, state) => {
    Object.assign(h, state)
    render(<AccountAgreementCard schoolId="s" studentId="stu-1" settings={settings} format={format} />)
    expect(screen.getByRole('alert')).toHaveTextContent('studentAccount.agreementHistory.failed')
    fireEvent.click(screen.getByRole('button', { name: 'studentAccount.agreementHistory.retry' }))
    expect(h.refetch).toHaveBeenCalled()
  })

  it.each([403, 404])('stays out of the way on a %i', (status) => {
    h.error = { status }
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

  it('shows paid and outstanding next to billed, and a dash when the server omits them', () => {
    h.data = {
      items: [
        {
          agreementId: 'agr-1', title: 'Sharma family', status: 'active',
          effectiveFrom: '2026-04-14', effectiveTo: '2027-04-13', coveredFeeTypes: [],
          allocation: 12000, billed: 4000, paid: 1500, outstanding: 2500, notYetBilled: 8000,
        },
        {
          agreementId: 'agr-2', title: 'Older server', status: 'active',
          effectiveFrom: '2026-04-14', effectiveTo: '2027-04-13', coveredFeeTypes: ['tuition'],
          allocation: 100, billed: 50, notYetBilled: 50,
        },
      ],
    }
    render(<AccountAgreementCard schoolId="s" studentId="stu-1" settings={settings} format={format} />)
    const [first, second] = screen.getAllByRole('region')
    const figure = (region: HTMLElement, label: string) =>
      Array.from(region.querySelectorAll('dt')).find((dt) => dt.textContent === label)?.nextElementSibling?.textContent
    expect(figure(first, 'studentAccount.agreement.paid')).toBe('Rs 1500')
    expect(figure(first, 'studentAccount.agreement.outstanding')).toBe('Rs 2500')
    expect(figure(second, 'studentAccount.agreement.paid')).toBe('—')
    expect(figure(second, 'studentAccount.agreement.outstanding')).toBe('—')
  })

  it('links to the invoices the agreement chain priced, only when the server names the chain', () => {
    h.data = {
      items: [
        {
          agreementId: 'agr-2', agreementChainId: 'agr-1', title: 'Sharma family', status: 'active',
          effectiveFrom: '2026-04-14', effectiveTo: '2027-04-13', coveredFeeTypes: [],
          allocation: 100, billed: 0, notYetBilled: 100,
        },
        {
          agreementId: 'agr-9', title: 'Older server', status: 'active',
          effectiveFrom: '2026-04-14', effectiveTo: '2027-04-13', coveredFeeTypes: [],
          allocation: 100, billed: 0, notYetBilled: 100,
        },
      ],
    }
    render(<AccountAgreementCard schoolId="s" studentId="stu-1" settings={settings} format={format} />)
    const links = screen.getAllByRole('link', { name: 'studentAccount.agreement.viewInvoices' })
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAttribute('href', '/invoices?agreementChainId=agr-1&agreementTitle=Sharma+family')
  })
})
