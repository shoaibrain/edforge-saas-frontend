/**
 * FIN-AG loose ends: the side panel names who approved the pricing terms and
 * when (never a bare user id), and shows a short terms hash with the full
 * hash in a tooltip.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o ? `${k}|${Object.values(o).join('|')}` : k),
  }),
}))
vi.mock('../InvoiceActivityTimeline', () => ({ InvoiceActivityTimeline: () => null }))
vi.mock('../../audit/AuditTrailCard', () => ({ AuditTrailCard: () => null }))

import { InvoiceDetailAside } from '../InvoiceDetailAside'

const settings = {
  currency: 'NPR', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', locale: 'en-US', timezone: 'Asia/Kathmandu',
} as never
const HASH = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789'
const base = {
  id: 'inv-1', invoiceNumber: 'INV-1', studentId: 'stu-1', studentName: 'Sita Sharma', status: 'issued',
  issuedDate: '2026-09-02', dueDate: '2026-09-30', academicYear: '2026', lineItems: [],
  grandTotal: 100, amountPaid: 0, amountDue: 100, agreementTermsVersion: 2,
}
const renderAside = (extra: Record<string, unknown>) =>
  render(
    <InvoiceDetailAside
      invoice={{ ...base, ...extra } as never}
      payments={[]}
      settings={settings}
      format={(n) => String(n)}
    />,
  )

afterEach(cleanup)

describe('InvoiceDetailAside — agreement approval', () => {
  it('names the approver and the approval date', () => {
    renderAside({ agreementApprovedBy: 'Hari Admin', agreementApprovedAt: '2026-09-01T04:00:00Z' })
    expect(screen.getByText(/^invoiceDetail\.aside\.approvedByOn\|Hari Admin\|/)).toBeInTheDocument()
  })

  it('shows only the date when the approver is a user id', () => {
    renderAside({
      agreementApprovedBy: '3f2b8c1e-9d4a-4b6e-8f1a-2c3d4e5f6a7b',
      agreementApprovedAt: '2026-09-01T04:00:00Z',
    })
    expect(screen.getByText(/^invoiceDetail\.aside\.approvedOn\|/)).toBeInTheDocument()
    expect(screen.queryByText(/3f2b8c1e/)).not.toBeInTheDocument()
  })

  it('shows the first 8 characters of the terms hash with the full hash in a tooltip', async () => {
    renderAside({ agreementTermsHash: HASH })
    const short = screen.getByText('abcdef01')
    expect(screen.queryByText(new RegExp(HASH))).not.toBeInTheDocument()
    fireEvent.mouseEnter(short.parentElement as HTMLElement)
    expect(await screen.findByText(`invoiceDetail.aside.termsHashTooltip|${HASH}`)).toBeInTheDocument()
  })

  it('shows no approval or hash row without the fields', () => {
    renderAside({})
    expect(screen.queryByText('invoiceDetail.aside.termsApproval')).not.toBeInTheDocument()
    expect(screen.queryByText('invoiceDetail.aside.termsHash')).not.toBeInTheDocument()
  })
})
