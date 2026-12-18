/**
 * Credit notes page (#630), mocked at the API boundary: the band counts every
 * note of the school and refreshes with the list after an apply or a cancel,
 * filters go to the server, "Show more" follows the cursor, and the quick
 * look names the invoices a note went to, applies (key in the body) and
 * cancels.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { act, render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { note } from '../../../../components/billing/credit-notes/__tests__/credit-note-fixture'

const h = vi.hoisted(() => ({
  search: {} as Record<string, unknown>,
  navigate: vi.fn(),
  approver: true,
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiDelete: vi.fn(),
}))

vi.mock('@edforge/api-client', () => ({
  apiGet: (...a: unknown[]) => h.apiGet(...a),
  apiPost: (...a: unknown[]) => h.apiPost(...a),
  apiDelete: (...a: unknown[]) => h.apiDelete(...a),
  apiPatch: vi.fn(),
}))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-24', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD', locale: 'en-US' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ formatWhole: (n: number) => `Rs ${n}`, format: (n: number) => `Rs ${n}` }) }))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => h.approver, usePermission: () => true }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => h.search,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import CreditNotesPage from '../index'
import { resetChargeAdjustmentsForTests } from '../../../../lib/charge-adjustments'

const LIST = '/finance/schools/school-1/credit-notes'
const NOTES = [
  note({ id: 'cn-1', remainingAmount: 3000, appliedToInvoices: [{ invoiceId: 'inv-0', amount: 2000, appliedAt: '2026-11-10T00:00:00Z' }] }),
  note({ id: 'cn-2', studentId: 'st-2', status: 'cancelled', type: 'grant' }),
]
const INVOICE = { id: 'inv-1', invoiceNumber: 'INV-0001', studentId: 'st-1', status: 'issued', amountDue: 2500, currency: 'NPR', dueDate: '2026-12-01', lineItems: [] }
let notes = NOTES

function routeGet(url: string, params?: Record<string, unknown>) {
  if (url === LIST) {
    if (params?.cursor === 'p2') return Promise.resolve({ items: [note({ id: 'cn-3', studentId: 'st-3' })], hasMore: false })
    return Promise.resolve({ items: notes, lastEvaluatedKey: 'p2', hasMore: true })
  }
  if (url === '/finance/schools/school-1/invoices/inv-0') return Promise.resolve({ ...INVOICE, id: 'inv-0', invoiceNumber: 'INV-0000' })
  if (url === '/finance/schools/school-1/student-accounts') {
    const names: Record<string, string> = { 'st-1': 'Asha Rai', 'st-2': 'Bikash Thapa', 'st-3': 'Chandra Gurung' }
    return Promise.resolve({ items: [{ studentId: params?.studentId, studentName: names[params?.studentId as string], openingBalanceRemaining: 0 }], hasMore: false })
  }
  if (url === '/finance/schools/school-1/invoices') return Promise.resolve({ items: [INVOICE], hasMore: false })
  if (url.startsWith('/users/')) return Promise.resolve({ displayName: 'Principal Sharma' })
  return Promise.reject(new Error(`unexpected GET ${url}`))
}

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <CreditNotesPage />
    </QueryClientProvider>,
  )

beforeEach(() => {
  notes = NOTES
  h.search = {}
  h.approver = true
  h.navigate.mockReset()
  h.apiGet.mockReset().mockImplementation(routeGet)
  h.apiPost.mockReset()
  h.apiDelete.mockReset()
  vi.stubEnv('PUBLIC_FINANCE_CHARGE_ADJUSTMENTS', 'true')
  resetChargeAdjustmentsForTests()
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('Credit notes page', () => {
  it('counts the band from every note of the school, not the first page of the list', async () => {
    renderPage()
    expect(await screen.findByText('Asha Rai')).toBeTruthy()
    const band = screen.getByRole('region', { name: 'creditNotes.title' })
    expect(await within(band).findByText('Rs 8000')).toBeTruthy()
    expect(within(band).queryByText('creditNotes.band.partial')).toBeNull()
    expect(screen.queryByText('Chandra Gurung')).toBeNull()
    expect(h.apiGet).toHaveBeenCalledWith(LIST, { limit: 50 })
    expect(h.apiGet).toHaveBeenCalledWith(LIST, { limit: 100 })
    expect(h.apiGet).toHaveBeenCalledWith(LIST, { limit: 100, cursor: 'p2' })
  })

  it('says the band is a floor when the read stops with notes unread', async () => {
    h.apiGet.mockImplementation((url: string, params?: Record<string, unknown>) =>
      url === LIST && params?.limit === 100 ? Promise.resolve({ items: NOTES, hasMore: true }) : routeGet(url, params),
    )
    renderPage()
    const band = screen.getByRole('region', { name: 'creditNotes.title' })
    expect(await within(band).findByText('creditNotes.band.partial')).toBeTruthy()
    expect(within(band).getByText('Rs 3000')).toBeTruthy()
    expect(within(band).getByText(/creditNotes\.band\.active\.unit .*creditNotes\.band\.soFar/)).toBeTruthy()
  })

  it('reads the next page from the cursor as the list nears its end', async () => {
    let seen: IntersectionObserverCallback | undefined
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          seen = cb
        }
        observe() {}
        disconnect() {}
        unobserve() {}
        takeRecords() {
          return []
        }
      },
    )
    renderPage()
    await screen.findByText('Asha Rai')
    await waitFor(() => expect(seen).toBeDefined())
    act(() => seen!([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver))
    expect(await screen.findByText('Chandra Gurung')).toBeTruthy()
    expect(h.apiGet).toHaveBeenCalledWith(LIST, { limit: 50, cursor: 'p2' })
    vi.unstubAllGlobals()
  })

  it('filters on the server by state and kind', async () => {
    h.search = { status: 'active', type: 'scholarship' }
    renderPage()
    await screen.findByText('Asha Rai')
    expect(h.apiGet).toHaveBeenCalledWith(LIST, { status: 'active', type: 'scholarship', limit: 50 })
  })

  it('a row opens the quick look through the URL', async () => {
    renderPage()
    fireEvent.click(await screen.findByText('Asha Rai'))
    const call = h.navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
    expect(call.search({})).toMatchObject({ sel: 'cn-1' })
  })

  it('offers New credit note only to an approver', async () => {
    h.approver = false
    renderPage()
    await screen.findByText('Asha Rai')
    expect(screen.queryByRole('button', { name: /creditNotes.new/ })).toBeNull()
    expect(screen.getByText('creditNotes.approverOnly')).toBeTruthy()
  })

  it('applies the note to one of the student’s unpaid invoices, with the key in the body', async () => {
    h.search = { sel: 'cn-1' }
    h.apiPost.mockResolvedValue(note({ id: 'cn-1', remainingAmount: 500 }))
    renderPage()
    const panel = await screen.findByRole('complementary', { name: 'creditNotes.quick.label' })
    fireEvent.click(within(panel).getByRole('button', { name: 'creditNotes.quick.apply' }))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByText(/INV-0001/)
    const amount = dialog.querySelector('#apply-credit-amount') as HTMLInputElement
    expect(amount.value).toBe('')
    fireEvent.click(within(dialog).getByRole('button', { name: 'creditNotes.apply.useFull {"amount":"Rs 2500"}' }))
    expect(amount.value).toBe('2500')
    fireEvent.click(within(dialog).getByRole('button', { name: 'creditNotes.apply.submit' }))
    await waitFor(() => expect(h.apiPost).toHaveBeenCalled())
    const [url, body] = h.apiPost.mock.calls[0] as [string, { invoiceId: string; amount: number; idempotencyKey: string }]
    expect(url).toBe('/finance/schools/school-1/credit-notes/cn-1/apply')
    expect(body).toMatchObject({ invoiceId: 'inv-1', amount: 2500 })
    expect(body.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
    expect(h.apiGet).toHaveBeenCalledWith('/finance/schools/school-1/invoices', expect.objectContaining({ studentId: 'st-1' }))
  })

  it('names the invoices a note went to, linked to each invoice', async () => {
    h.search = { sel: 'cn-1' }
    renderPage()
    const panel = await screen.findByRole('complementary', { name: 'creditNotes.quick.label' })
    const link = await within(panel).findByRole('link', { name: 'INV-0000' })
    expect(link.getAttribute('href')).toBe('/invoices/$invoiceId')
    expect(within(panel).queryByText('creditNotes.quick.openInvoice')).toBeNull()
  })

  it('refreshes the band with the list after an apply', async () => {
    h.search = { sel: 'cn-1' }
    h.apiPost.mockImplementation(() => {
      notes = [note({ ...NOTES[0], remainingAmount: 500, appliedToInvoices: [...NOTES[0]!.appliedToInvoices, { invoiceId: 'inv-1', amount: 2500, appliedAt: '2026-11-24T00:00:00Z' }] }), NOTES[1]!]
      return Promise.resolve(notes[0])
    })
    renderPage()
    const band = screen.getByRole('region', { name: 'creditNotes.title' })
    expect(await within(band).findByText('Rs 8000')).toBeTruthy()
    const panel = await screen.findByRole('complementary', { name: 'creditNotes.quick.label' })
    fireEvent.click(within(panel).getByRole('button', { name: 'creditNotes.quick.apply' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(await within(dialog).findByRole('button', { name: 'creditNotes.apply.useFull {"amount":"Rs 2500"}' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'creditNotes.apply.submit' }))
    expect(await within(band).findByText('Rs 5500')).toBeTruthy()
  })

  it('refreshes the band with the list after a cancel', async () => {
    h.search = { sel: 'cn-1' }
    h.apiDelete.mockImplementation(() => {
      notes = [note({ ...NOTES[0], status: 'cancelled' }), NOTES[1]!]
      return Promise.resolve(undefined)
    })
    renderPage()
    const band = screen.getByRole('region', { name: 'creditNotes.title' })
    expect(await within(band).findByText('Rs 8000')).toBeTruthy()
    const panel = await screen.findByRole('complementary', { name: 'creditNotes.quick.label' })
    fireEvent.click(within(panel).getByRole('button', { name: 'creditNotes.quick.cancel' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'creditNotes.cancel.confirm' }))
    expect(await within(band).findByText('Rs 5000')).toBeTruthy()
  })

  it('cancels after a confirm', async () => {
    h.search = { sel: 'cn-1' }
    h.apiDelete.mockResolvedValue(undefined)
    renderPage()
    const panel = await screen.findByRole('complementary', { name: 'creditNotes.quick.label' })
    fireEvent.click(within(panel).getByRole('button', { name: 'creditNotes.quick.cancel' }))
    const confirm = await screen.findByRole('alertdialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'creditNotes.cancel.confirm' }))
    await waitFor(() => expect(h.apiDelete).toHaveBeenCalledWith('/finance/schools/school-1/credit-notes/cn-1'))
  })

  it('does not offer Apply on a cancelled note, and shows it from the server when it is not loaded', async () => {
    h.search = { sel: 'cn-9' }
    h.apiGet.mockImplementation((url: string, params?: Record<string, unknown>) =>
      url === `${LIST}/cn-9` ? Promise.resolve(note({ id: 'cn-9', status: 'cancelled' })) : routeGet(url, params),
    )
    renderPage()
    const panel = await screen.findByRole('complementary', { name: 'creditNotes.quick.label' })
    expect(within(panel).queryByRole('button', { name: 'creditNotes.quick.apply' })).toBeNull()
    expect(within(panel).queryByRole('button', { name: 'creditNotes.quick.cancel' })).toBeNull()
  })

  it('says so in the list area when the list cannot be read, keeping the band and New credit note', async () => {
    h.apiGet.mockImplementation((url: string) => (url === LIST ? Promise.reject({ response: { status: 500 } }) : routeGet(url)))
    renderPage()
    expect(await screen.findByText('creditNotes.empty.error')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'creditNotes.empty.retry' })).toBeTruthy()
    const band = screen.getByRole('region', { name: 'creditNotes.title' })
    expect(within(band).getAllByText('—')).toHaveLength(3)
    expect(within(band).getByRole('button', { name: 'creditNotes.new' })).toBeTruthy()
  })
})
