/**
 * S4-08 (#872): the Invoices month strip, the Due/Issued tabs and the chip
 * counts come from the server's invoice totals (`invoices/totals`) for the
 * list's filters without the status, so every chip has its count.
 *
 * - The chips count by stored status (Open from `open`, Late from `late`;
 *   cancelled is never listed, so All leaves it out).
 * - The strip shows the year's months from `byMonth`; picking one shows its
 *   billed, collected and owed.
 * - No counts and no strip while the totals load, or when they are partial
 *   (`truncated`): never a short figure.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import { state, reset, invoice, serverList, serverTotals, totals } from './invoices-page-harness'
import { paritySummary } from '../../../../../../../test-utils/fixtures/parity-school'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['accountant'], useIsConcessionApprover: () => true, usePermission: () => true }))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isLoading: false }),
    useInvoicesInfinite: (...a: Parameters<typeof serverList>) => serverList(...a),
    useInvoiceTotals: (...a: Parameters<typeof serverTotals>) => serverTotals(...a),
    useDashboardSummary: () => ({ data: state.summary, isLoading: state.summary === undefined }),
    useGradingPeriods: () => ({ data: [] }),
    useFeeStructures: () => ({ data: [] }),
    useExportInvoicesCsv: () => ({ mutate: vi.fn(), isPending: false }),
    useIssueInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCancelInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useBulkIssueInvoices: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDownloadInvoicePdf: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  }
})
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-20', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [{ value: '', label: 'All' }, { value: '5', label: 'Grade 5' }] }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US' }),
  useFinanceSettingsReady: () => state.settingsReady,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => state.search }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))

import InvoicesPage from '../index'

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <InvoicesPage />
    </QueryClientProvider>,
  )
const chip = (name: RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  reset()
  state.summary = paritySummary()
  state.totals = totals()
  state.invoices = [invoice({ id: 'a', invoiceNumber: 'INV-A', status: 'issued' })]
})

describe('Invoices totals (S4-08)', () => {
  it('asks for the totals of the year, grade and search, without the status, by due month', () => {
    state.search = { chip: 'paid', grade: '5', q: 'bina' }
    renderPage()
    expect(state.totalsCalls.at(-1)).toEqual({ academicYear: '2083', gradeLevel: '5', search: 'bina', monthBy: 'due' })
  })

  it('asks by issue month on the Issued tab', () => {
    state.search = { by: 'issued' }
    renderPage()
    expect(state.totalsCalls.at(-1)).toMatchObject({ monthBy: 'issued' })
    expect(screen.getByRole('tab', { name: 'invoicesMonth.view.issued' }).getAttribute('aria-selected')).toBe('true')
  })

  it('counts every chip and Late from the totals; All leaves out cancelled', () => {
    renderPage()
    expect(chip(/^invoicesMonth\.chips\.all/).textContent).toContain('234')
    expect(chip(/^invoicesMonth\.chips\.draft/).textContent).toContain('12')
    expect(chip(/^invoicesMonth\.chips\.open/).textContent).toContain('118')
    expect(chip(/^invoicesMonth\.chips\.paid/).textContent).toContain('100')
    expect(chip(/^invoicesMonth\.chips\.written_off/).textContent).toContain('4')
    expect(chip(/^invoicesMonth\.chips\.late/).textContent).toContain('31')
  })

  it("shows the year's months from byMonth, and a picked month's figures", () => {
    const { unmount } = renderPage()
    expect(screen.getByRole('radio', { name: /invoicesMonth\.strip\.aria .*"month":"November".*"percent":29/ })).toBeTruthy()
    expect(screen.getByRole('radio', { name: /invoicesMonth\.strip\.aria .*"month":"April".*"percent":0/ })).toBeTruthy()
    unmount()
    state.search = { month: '2026-11' }
    renderPage()
    expect(screen.getByText('invoicesMonth.due.label {"month":"November"}')).toBeTruthy()
    expect(screen.getByText('invoicesMonth.due.invoices {"count":140}')).toBeTruthy()
    expect(screen.getByText(/invoicesMonth\.due\.caption .*"percent":29/)).toBeTruthy()
  })

  it('shows no counts and no months while the totals load or when they are partial', () => {
    state.totals = undefined
    const { unmount } = renderPage()
    expect(chip(/^invoicesMonth\.chips\.open/).textContent).toBe('invoicesMonth.chips.open')
    expect(chip(/^invoicesMonth\.chips\.late/).textContent).toBe('invoicesMonth.chips.late')
    expect(screen.queryByRole('radio', { name: /invoicesMonth\.strip\.aria/ })).toBeNull()
    unmount()
    state.totals = totals({ truncated: true })
    renderPage()
    expect(chip(/^invoicesMonth\.chips\.all/).textContent).toBe('invoicesMonth.chips.all')
    expect(screen.queryByRole('radio', { name: /invoicesMonth\.strip\.aria/ })).toBeNull()
  })
})
