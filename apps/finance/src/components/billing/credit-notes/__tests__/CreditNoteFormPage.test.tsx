/**
 * New credit note (#630), mocked at the API boundary: the create body, the
 * approver gate, and the server's refusals in plain words.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const h = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), navigate: vi.fn(), approver: true }))
vi.mock('@edforge/api-client', () => ({
  apiGet: (...a: unknown[]) => h.apiGet(...a),
  apiPost: (...a: unknown[]) => h.apiPost(...a),
  apiDelete: vi.fn(),
  apiPatch: vi.fn(),
}))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-24', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', locale: 'en-US' }),
  useFinanceSettingsReady: () => true,
  useSchoolCurrency: () => 'NPR',
}))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ formatWhole: (n: number) => `Rs ${n}` }) }))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => h.approver }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { state: { studentName: 'Asha Rai' } } }),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { CreditNoteFormPage } from '../CreditNoteFormPage'

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <CreditNoteFormPage search={{ studentId: 'st-1' }} />
    </QueryClientProvider>,
  )
const fill = () => {
  fireEvent.change(document.getElementById('credit-note-amount')!, { target: { value: '5000' } })
  fireEvent.change(document.getElementById('credit-note-description')!, { target: { value: '  Merit scholarship ' } })
}
const create = () => screen.getByRole('button', { name: /^creditNotes\.form\.(create|issueFor)/ }) as HTMLButtonElement
const confirm = () => fireEvent.click(screen.getByRole('button', { name: 'creditNotes.form.confirm' }))
const envelope = (status: number, code?: string, params?: Record<string, unknown>) => ({
  response: { status, data: { statusCode: status, errorCode: 'X', ...(code && { code }), ...(params && { params }), message: 'raw server text' } },
})

beforeEach(() => {
  h.approver = true
  h.apiGet.mockReset().mockResolvedValue([])
  h.apiPost.mockReset()
  h.navigate.mockReset()
})
afterEach(cleanup)

describe('New credit note', () => {
  it('creates for the picked student in the school currency, then opens it in the list', async () => {
    h.apiPost.mockResolvedValue({ id: 'cn-new' })
    renderPage()
    fill()
    fireEvent.click(create())
    confirm()
    await waitFor(() => expect(h.navigate).toHaveBeenCalledWith({ to: '/credit-notes', search: { sel: 'cn-new' } }))
    expect(h.apiPost).toHaveBeenCalledWith('/finance/schools/school-1/credit-notes', {
      studentId: 'st-1',
      amount: 5000,
      currency: 'NPR',
      type: 'scholarship',
      description: 'Merit scholarship',
      effectiveDate: '2026-11-24',
    })
  })

  it('sends the kind, who funds it and the end date when given', async () => {
    h.apiPost.mockResolvedValue({ id: 'cn-new' })
    renderPage()
    fill()
    fireEvent.click(screen.getByRole('button', { name: 'creditNotes.types.grant' }))
    fireEvent.change(document.getElementById('credit-note-funding')!, { target: { value: 'Village trust' } })
    fireEvent.click(screen.getByLabelText(/creditNotes.form.expires/))
    fireEvent.change(document.getElementById('credit-note-until')!, { target: { value: '2027-04-13' } })
    fireEvent.click(create())
    confirm()
    await waitFor(() => expect(h.apiPost).toHaveBeenCalled())
    expect(h.apiPost.mock.calls[0]![1]).toMatchObject({ type: 'grant', fundingSource: 'Village trust', expiryDate: '2027-04-13' })
  })

  it('says what is missing and posts nothing', () => {
    renderPage()
    fireEvent.click(create())
    expect(screen.getByText('creditNotes.form.errors.amount')).toBeTruthy()
    expect(screen.getByText('creditNotes.form.errors.description')).toBeTruthy()
    expect(h.apiPost).not.toHaveBeenCalled()
  })

  it('tells anyone but an approver who can create one, and does not let them try', () => {
    h.approver = false
    renderPage()
    expect(screen.getByText('creditNotes.approverOnly')).toBeTruthy()
    expect(create().disabled).toBe(true)
  })

  it.each([
    [envelope(403, 'APPROVER_REQUIRED', { action: 'credit_note_create' }), 'financeErrors.approverRequiredFor.credit_note_create'],
    [envelope(404, 'STUDENT_NOT_IN_SCHOOL'), 'financeErrors.studentNotInSchool'],
    [envelope(404), 'creditNotes.form.noAccount'],
    [envelope(400), 'raw server text'],
  ])('reads a refusal in plain words (%#)', async (err, message) => {
    h.apiPost.mockRejectedValue(err)
    renderPage()
    fill()
    fireEvent.click(create())
    confirm()
    expect((await screen.findByRole('alert')).textContent).toBe(message)
  })

  it('confirms on two equal choices, with the balance before and after (C-7)', async () => {
    h.apiGet.mockImplementation(async (url: string) => (url.includes('student-accounts') ? { items: [{ id: 'acc-1', studentId: 'st-1', balance: 6300 }], hasMore: false } : []))
    renderPage()
    fill()
    expect(create().textContent).toContain('creditNotes.form.issueFor')
    fireEvent.click(create())
    const back = screen.getByRole('button', { name: 'creditNotes.form.goBack' })
    const go = screen.getByRole('button', { name: 'creditNotes.form.confirm' })
    expect(back.className).toBe(go.className)
    await waitFor(() => expect(screen.getByText(/creditNotes.form.confirmBody/).textContent).toContain('Rs 1300'))
    fireEvent.click(back)
    expect(h.apiPost).not.toHaveBeenCalled()
  })
})
