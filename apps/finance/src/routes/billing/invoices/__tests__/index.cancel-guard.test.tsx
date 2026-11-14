/**
 * FIN-2.23 review fix: cancelling from the LIST must see what the row holds.
 * The rows arrive after the first render (loading → loaded), which is exactly
 * when a lookup through the memoised columns read a stale, empty list and
 * offered to cancel a part-paid invoice.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react'
import { toast } from 'sonner'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'

// Stable across renders, as the real hooks are: otherwise the columns memo
// rebuilds on every render and hides the stale closure.
const h = vi.hoisted(() => ({
  items: [] as unknown[],
  t: (k: string) => k,
  navigate: vi.fn(() => undefined),
  settings: {
    currency: 'NPR',
    timezone: 'Asia/Kathmandu',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: '12h',
    calendarSystem: 'gregorian',
    enableDualDateDisplay: false,
    numberFormat: 'south_asian',
    locale: 'en-US',
    weekStartsOn: 'sunday',
  },
  issue: { mutateAsync: () => Promise.resolve(), isPending: false },
  cancel: { mutateAsync: vi.fn(() => Promise.resolve()), isPending: false },
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useInvoicesInfinite: () => ({
      items: h.items,
      isLoading: false,
      hasMore: false,
      loadMore: vi.fn(),
      isFetchingNextPage: false,
      totalLoaded: h.items.length,
      error: null,
      refetch: vi.fn(),
    }),
    useDashboardSummary: () => ({ data: undefined, isLoading: false }),
    useIssueInvoice: () => h.issue,
    useCancelInvoice: () => h.cancel,
    useBulkIssueInvoices: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDownloadInvoicePdf: () => ({ mutate: vi.fn(), isPending: false }),
    useFeeStructures: () => ({ data: [] }),
    useAcademicYears: () => ({ data: [] }),
  }
})
vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => h.settings,
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => ({}),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: h.t, i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))

import InvoicesPage from '../index'

const overduePartPaid = {
  id: 'inv-7',
  invoiceNumber: 'INV-2082-0007',
  studentId: 'stu-1',
  studentName: 'Aarav Sharma',
  status: 'overdue',
  grandTotal: 5000,
  amountPaid: 1500,
  amountDue: 3500,
  dueDate: '2026-10-01',
  issuedDate: '2026-09-01',
  lineItems: [],
  currency: 'NPR',
  createdAt: '2026-09-01T00:00:00.000Z',
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const ui = () => (
    <QueryClientProvider client={client}>
      <InvoicesPage />
    </QueryClientProvider>
  )
  const view = render(ui())
  return { rerender: () => view.rerender(ui()) }
}

afterEach(() => {
  cleanup()
  h.items = []
  h.cancel.mutateAsync.mockReset().mockImplementation(() => Promise.resolve())
  h.navigate.mockClear()
  vi.mocked(toast.error).mockClear()
})

// This spec drives the desktop table (it finds an invoice by its <tr>). uat's
// DataTable renders phone cards below 640px, and the jsdom matchMedia stub
// reads as a phone, so pin a desktop viewport for these assertions.
beforeEach(() => {
  window.matchMedia = vi.fn((query: string) => {
    const min = query.match(/min-width:\s*(\d+)px/)
    return {
      matches: min ? 1280 >= Number(min[1]) : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }
  }) as unknown as typeof window.matchMedia
})

describe('InvoicesPage cancel guard (list)', () => {
  it('a part-paid invoice that loads after the first render cannot be cancelled from its row', () => {
    const { rerender } = renderPage()
    h.items = [overduePartPaid]
    rerender()

    const row = screen.getByText('INV-2082-0007').closest('tr') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'actions.cancel' }))

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('alert')).toBeTruthy()
    expect(within(dialog).queryByRole('textbox')).toBeNull()
    expect((within(dialog).getByRole('button', { name: 'invoices.cancelInvoice' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('a server refusal because the invoice holds payments says why and links to them', async () => {
    const unpaid = { ...overduePartPaid, id: 'inv-8', invoiceNumber: 'INV-2082-0008', status: 'issued', amountPaid: 0, amountDue: 5000 }
    h.items = [unpaid]
    h.cancel.mutateAsync.mockImplementation(() =>
      Promise.reject(Object.assign(new Error('x'), { response: { status: 409, data: { code: 'INVOICE_HAS_PAYMENTS', message: 'raw' } } })),
    )
    renderPage()
    const row = screen.getByText('INV-2082-0008').closest('tr') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'actions.cancel' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Entered twice' } })
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'invoices.cancelInvoice' }))
    })

    const [message, options] = vi.mocked(toast.error).mock.calls[0] as [string, { action?: { label: string; onClick: () => void } }]
    expect(message).toBe('financeErrors.invoiceHasPayments')
    expect(options.action?.label).toBe('financeErrors.viewPayments')
    options.action?.onClick()
    expect(h.navigate).toHaveBeenCalledWith({ to: '/invoices/$invoiceId', params: { invoiceId: 'inv-8' } })
  })
})
