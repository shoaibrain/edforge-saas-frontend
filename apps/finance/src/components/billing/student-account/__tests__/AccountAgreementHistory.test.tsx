/**
 * The account page's agreement history (#630): every agreement that named
 * the student, newest first, each linked; the status filter goes to the
 * server; refusals in plain words; agreements turned off hide the card.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'

const h = vi.hoisted(() => ({ apiGet: vi.fn() }))
vi.mock('@edforge/api-client', () => ({ apiGet: (...a: unknown[]) => h.apiGet(...a), apiPost: vi.fn(), apiDelete: vi.fn(), apiPatch: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params }: { children: ReactNode; to: string; params?: Record<string, string> }) => (
    <a href={Object.entries(params ?? {}).reduce((p, [k, v]) => p.replace(`$${k}`, v), to)}>{children}</a>
  ),
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

import { AccountAgreementHistory } from '../AccountAgreementHistory'

const settings = { calendarSystem: 'gregorian', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', locale: 'en-US' } as ResolvedSettings
const agreement = (id: string, o: Record<string, unknown> = {}) => ({
  id,
  title: `Siblings ${id}`,
  status: 'active',
  termsVersion: 1,
  effectiveFrom: '2026-04-14',
  effectiveTo: '2027-04-13',
  ...o,
})
const envelope = (status: number) => ({
  response: { status, data: { statusCode: status, errorCode: 'FORBIDDEN', message: 'Permission denied: billing:manage', timestamp: '2026-11-24T00:00:00Z', path: '/x' } },
})
const renderCard = (cardSettings: ResolvedSettings = settings) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AccountAgreementHistory schoolId="school-1" studentId="st-1" settings={cardSettings} />
    </QueryClientProvider>,
  )

beforeEach(() => {
  h.apiGet.mockReset()
})
afterEach(cleanup)

describe('AccountAgreementHistory', () => {
  it('lists every version, newest first, each linked to its agreement page', async () => {
    h.apiGet.mockResolvedValueOnce({
      items: [
        agreement('a-old', { status: 'superseded', effectiveFrom: '2025-04-14', effectiveTo: '2026-04-13' }),
        agreement('a-v1', { status: 'superseded' }),
        agreement('a-v2', { termsVersion: 2 }),
      ],
    })
    renderCard()
    const links = await screen.findAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/agreements/a-v2', '/agreements/a-v1', '/agreements/a-old'])
    expect(h.apiGet).toHaveBeenCalledWith('/finance/students/st-1/agreements', { schoolId: 'school-1' })
    expect(screen.getByText('agreement.termsVersion {"version":2}')).toBeInTheDocument()
  })

  it('sends the picked status to the server and says when none has it', async () => {
    h.apiGet.mockResolvedValueOnce({ items: [agreement('a-1')] }).mockResolvedValueOnce({ items: [] })
    renderCard()
    await screen.findByRole('link')
    fireEvent.click(screen.getByRole('button', { name: /studentAccount\.agreementHistory\.filter/ }))
    fireEvent.click(await screen.findByRole('option', { name: 'status.cancelled' }))
    expect(await screen.findByText('studentAccount.agreementHistory.noneStatus')).toBeInTheDocument()
    expect(h.apiGet).toHaveBeenLastCalledWith('/finance/students/st-1/agreements', { schoolId: 'school-1', status: 'cancelled' })
  })

  it('dates each agreement in the school calendar: BS first, the AD dates beneath', async () => {
    h.apiGet.mockResolvedValueOnce({ items: [agreement('a-1')] })
    renderCard({ ...settings, calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' } as ResolvedSettings)
    expect(await screen.findByText('agreement.effectivePeriod {"from":"1 Baishakh 2083","to":"30 Chaitra 2083"}')).toBeInTheDocument()
    expect(screen.getByText('Apr 14, 2026 – Apr 13, 2027')).toBeInTheDocument()
    expect(screen.queryByText(/BS:/)).toBeNull()
  })

  it('a Gregorian school sees one line of dates', async () => {
    h.apiGet.mockResolvedValueOnce({ items: [agreement('a-1')] })
    renderCard()
    expect(await screen.findByText('agreement.effectivePeriod {"from":"Apr 14, 2026","to":"Apr 13, 2027"}')).toBeInTheDocument()
  })

  it('says when the student never had an agreement', async () => {
    h.apiGet.mockResolvedValueOnce({ items: [] })
    renderCard()
    expect(await screen.findByText('studentAccount.agreementHistory.none')).toBeInTheDocument()
  })

  it('a 403 says it needs billing manage, without a retry', async () => {
    h.apiGet.mockRejectedValueOnce(envelope(403))
    renderCard()
    expect(await screen.findByText(/studentAccount\.agreementHistory\.forbidden/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'studentAccount.agreementHistory.retry' })).toBeNull()
  })

  it('a failed read offers a retry; agreements turned off (404) hide the card', async () => {
    h.apiGet.mockRejectedValueOnce(envelope(400)).mockResolvedValueOnce({ items: [agreement('a-1')] })
    renderCard()
    fireEvent.click(await screen.findByRole('button', { name: 'studentAccount.agreementHistory.retry' }))
    expect(await screen.findByRole('link')).toBeInTheDocument()
    cleanup()

    h.apiGet.mockReset().mockRejectedValueOnce(envelope(404))
    const { container } = renderCard()
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})
