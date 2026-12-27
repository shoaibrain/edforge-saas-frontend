/**
 * The quick look and selection on Invoices: rows open beside the list and
 * close with Esc; Cancel is never offered on an invoice with money on it,
 * and a server refusal says why with a link to the payments; ticked rows
 * issue only their drafts.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import { state, reset, invoice, navigate, serverList, serverTotals } from './invoices-page-harness'

const { issueMock, cancelMock, bulkIssueMock, toastError } = vi.hoisted(() => ({ issueMock: vi.fn(), cancelMock: vi.fn(), bulkIssueMock: vi.fn(), toastError: vi.fn() }))
vi.mock('sonner', () => ({ toast: { error: (...a: unknown[]) => toastError(...a), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ usePermission: () => true, usePersonas: () => ['accountant'], useIsConcessionApprover: () => true }))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isLoading: false }),
    useInvoicesInfinite: (...a: Parameters<typeof serverList>) => serverList(...a),
    useInvoiceTotals: (...a: Parameters<typeof serverTotals>) => serverTotals(...a),
    useDashboardSummary: () => ({ data: state.summary, isLoading: false }),
    useGradingPeriods: () => ({ data: [] }),
    useFeeStructures: () => ({ data: [] }),
    useExportInvoicesCsv: () => ({ mutate: vi.fn(), isPending: false }),
    useIssueInvoice: () => ({ mutateAsync: issueMock, isPending: false }),
    useCancelInvoice: () => ({ mutateAsync: cancelMock, isPending: false }),
    useBulkIssueInvoices: () => ({ mutateAsync: bulkIssueMock, isPending: false }),
    useDownloadInvoicePdf: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  }
})
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-20', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [{ value: '', label: 'All' }] }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', timeFormat: '12h', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, numberFormat: 'south_asian', locale: 'ne-NP', weekStartsOn: 'sunday' }),
  useFinanceSettingsReady: () => state.settingsReady,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => state.search }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))

import InvoicesPage from '../index'

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <InvoicesPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  reset()
  issueMock.mockReset()
  cancelMock.mockReset()
  bulkIssueMock.mockReset()
  toastError.mockReset()
})

const lastSearch = () => {
  const call = navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
  return call.search({})
}

describe('Invoices quick look', () => {
  it('makes each row a real link to its quick look, and a click opens it (S6-05)', () => {
    window.history.replaceState(null, '', '/finance/invoices?status=open')
    state.invoices = [invoice({ id: 'a', invoiceNumber: 'INV-A' })]
    renderPage()
    const link = screen.getByText('INV-A').closest('a')!
    expect(link).toHaveAttribute('href', '/finance/invoices?status=open&sel=a')
    expect(link).toHaveAttribute('data-row-id', 'a')
    expect(link.closest('tr')).not.toHaveAttribute('tabindex')
    fireEvent.click(screen.getByText('INV-A'))
    expect(lastSearch()).toEqual({ sel: 'a' })
    // A new-tab click is the browser's: no in-app navigation.
    navigate.mockClear()
    fireEvent.click(link, { ctrlKey: true })
    expect(navigate).not.toHaveBeenCalled()
    window.history.replaceState(null, '', '/')
  })

  it('shows the invoice with Take a payment and View account, and closes on Esc', () => {
    state.invoices = [invoice({ id: 'a', invoiceNumber: 'INV-A' })]
    state.search = { sel: 'a' }
    renderPage()
    const panel = screen.getByRole('complementary', { name: 'invoicesMonth.quick.label' })
    expect(panel.textContent).toContain('INV-A')
    fireEvent.click(screen.getByRole('button', { name: 'invoicesMonth.quick.viewAccount' }))
    expect(navigate).toHaveBeenLastCalledWith({ to: '/accounts/$studentId', params: { studentId: 's-1' }, state: expect.any(Function) })
    expect(navigate.mock.lastCall?.[0].state({})).toEqual({ studentName: 'Aashik Chaudhary' })
    fireEvent.keyDown(panel, { key: 'Escape' })
    expect(lastSearch()).toEqual({ sel: undefined })
  })

  it('asks before issuing a draft, and issues only on the confirm', async () => {
    state.invoices = [invoice({ id: 'd', status: 'draft' })]
    state.search = { sel: 'd' }
    renderPage()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'invoicesMonth.quick.issue' })) })
    expect(issueMock).not.toHaveBeenCalled()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'invoices.issueConfirm.confirm' })) })
    expect(issueMock).toHaveBeenCalledWith('d')
  })
})

describe('Invoices cancel guard', () => {
  it('never offers Cancel on a part-paid invoice', () => {
    state.invoices = [invoice({ id: 'p', status: 'partially_paid', amountPaid: 400, amountDue: 500 })]
    state.search = { sel: 'p' }
    renderPage()
    expect(screen.queryByRole('button', { name: 'invoicesMonth.quick.cancel' })).toBeNull()
  })

  it('says why when the server refuses because the invoice holds payments, and links to them', async () => {
    state.invoices = [invoice({ id: 'i' })]
    state.search = { sel: 'i' }
    cancelMock.mockRejectedValue({ response: { status: 409, data: { code: 'INVOICE_HAS_PAYMENTS', message: 'has payments' } } })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'invoicesMonth.quick.cancel' }))
    const reason = await screen.findByRole('textbox')
    fireEvent.change(reason, { target: { value: 'Billed twice' } })
    const confirm = screen.getAllByRole('button').filter((b) => /cancel/i.test(b.textContent ?? '') && b.closest('[role="dialog"]')).at(-1)!
    fireEvent.click(confirm)
    await waitFor(() => expect(toastError).toHaveBeenCalled())
    const options = toastError.mock.calls.at(-1)?.[1] as { action?: { label: string } }
    expect(options?.action?.label).toBe('financeErrors.viewPayments')
  })
})

describe('Invoices selection', () => {
  it('ticks rows and issues only the drafts among them', async () => {
    state.invoices = [invoice({ id: 'd1', invoiceNumber: 'INV-D1', status: 'draft' }), invoice({ id: 'o1', invoiceNumber: 'INV-O1' })]
    renderPage()
    fireEvent.click(screen.getByRole('checkbox', { name: /INV-D1/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /INV-O1/ }))
    expect(screen.getByRole('toolbar', { name: 'invoicesMonth.selection.region' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /invoices.issue/ }))
    bulkIssueMock.mockResolvedValue({ issued: 1, failed: 0 })
    fireEvent.click(await screen.findByRole('button', { name: /invoices.issueCountInvoices/ }))
    await waitFor(() => expect(bulkIssueMock).toHaveBeenCalledWith({ invoiceIds: ['d1'] }))
  })

  it('shows the failure toast and keeps the selection when nothing was issued', async () => {
    state.invoices = [invoice({ id: 'd1', invoiceNumber: 'INV-D1', status: 'draft' })]
    renderPage()
    fireEvent.click(screen.getByRole('checkbox', { name: /INV-D1/ }))
    fireEvent.click(screen.getByRole('button', { name: /invoices.issue/ }))
    bulkIssueMock.mockResolvedValue({ issued: 0, failed: 1 })
    fireEvent.click(await screen.findByRole('button', { name: /invoices.issueCountInvoices/ }))
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('invoices.bulkIssueFailed'))
    expect(screen.getByRole('toolbar', { name: 'invoicesMonth.selection.region' })).toBeTruthy()
  })
})
