/**
 * The account page's credit notes (#630): the server cannot filter by
 * student, so the school's pages are read and this student's notes kept,
 * in effect first; a read that stops short says so.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { note } from '../../credit-notes/__tests__/credit-note-fixture'

const h = vi.hoisted(() => ({ apiGet: vi.fn(), approver: true }))
vi.mock('@edforge/api-client', () => ({ apiGet: (...a: unknown[]) => h.apiGet(...a), apiPost: vi.fn(), apiDelete: vi.fn(), apiPatch: vi.fn() }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-24', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => h.approver }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search }: { children: ReactNode; to: string; search?: Record<string, string> }) => <a href={`${to}?${new URLSearchParams(search).toString()}`}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

import { AccountCreditNotes } from '../AccountCreditNotes'

const settings = { calendarSystem: 'gregorian', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD' } as ResolvedSettings
const renderCard = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AccountCreditNotes schoolId="school-1" studentId="st-1" name="Asha Rai" settings={settings} format={(n) => `Rs ${n}`} />
    </QueryClientProvider>,
  )

beforeEach(() => {
  h.approver = true
  h.apiGet.mockReset()
})
afterEach(cleanup)

describe('AccountCreditNotes', () => {
  it('keeps this student’s notes from every page, in effect first, and links each one', async () => {
    h.apiGet
      .mockResolvedValueOnce({ items: [note({ id: 'cn-done', status: 'applied', remainingAmount: 0 }), note({ id: 'cn-x', studentId: 'st-2' })], lastEvaluatedKey: 'p2', hasMore: true })
      .mockResolvedValueOnce({ items: [note({ id: 'cn-live', type: 'grant', remainingAmount: 1200 })], hasMore: false })
    renderCard()
    const links = await screen.findAllByRole('link', { name: /creditNotes.types/ })
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/credit-notes?sel=cn-live', '/credit-notes?sel=cn-done'])
    expect(screen.getByText(/creditNotes.student.left .*Rs 1200/)).toBeTruthy()
    expect(h.apiGet).toHaveBeenLastCalledWith('/finance/schools/school-1/credit-notes', { limit: 100, cursor: 'p2' })
    expect(screen.getByRole('link', { name: 'creditNotes.new' }).getAttribute('href')).toBe('/credit-notes/new?studentId=st-1&studentName=Asha+Rai')
  })

  it('says when the student has none, and when the read stopped short', async () => {
    h.approver = false
    h.apiGet.mockResolvedValue({ items: [note({ studentId: 'st-2' })], hasMore: true })
    renderCard()
    expect(await screen.findByText('creditNotes.student.none')).toBeTruthy()
    expect(screen.getByText('creditNotes.student.partial')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'creditNotes.new' })).toBeNull()
  })

  it('says so when the notes cannot be read', async () => {
    h.apiGet.mockRejectedValue({ response: { status: 500 } })
    renderCard()
    expect(await screen.findByText(/creditNotes.student.failed/)).toBeTruthy()
  })
})
