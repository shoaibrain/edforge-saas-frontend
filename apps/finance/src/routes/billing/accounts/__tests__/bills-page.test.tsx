/**
 * Accounts by bill: each role opens on its late preset, the preset becomes the
 * server's filters, the counts are the invoice totals, and the accountant takes
 * a payment from the row while a vice principal cannot.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import Page from '../index'
import { invoice, loadMore, navigate, reset, serverList, serverTotals, state, totals } from '../../invoices/__tests__/invoices-page-harness'

const h = vi.hoisted(() => ({ personas: ['admin'] as string[], years: null as null | Record<string, unknown>, refetchYears: vi.fn() }))

vi.mock('@edforge/finance-services', () => ({
  useInvoicesInfinite: (...args: Parameters<typeof serverList>) => serverList(...args),
  useInvoiceTotals: (...args: Parameters<typeof serverTotals>) => serverTotals(...args),
  useAcademicYears: () => h.years ?? { data: [{ yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-14' }] },
  useFeeStructures: () => ({ data: [] }),
}))
vi.mock('../../../../components/billing/invoices-month/useInvoiceActions', () => ({ useInvoiceActions: () => ({ dialogs: null, issue: vi.fn(), issuing: false, cancel: vi.fn(), issueMany: vi.fn(), exportPdfs: vi.fn() }) }))
vi.mock('@edforge/abac', () => ({ usePersonas: () => h.personas, usePermission: () => true }))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<object>()), useIsPhone: () => false }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-21' }))
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [] }) }))
vi.mock('../../../../hooks/useYearLabel', () => ({ useYearLabel: () => ({ label: (y: { name: string }) => y.name }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => state.search,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

beforeEach(() => {
  reset()
  h.personas = ['admin']
  h.years = null
  state.search = { view: 'bills' }
  state.totals = totals()
  state.invoices = [
    invoice({ id: 'old', studentName: 'Old Bill', status: 'overdue', dueDate: '2026-08-01' }),
    invoice({ id: 'gone', studentName: 'Voided Bill', status: 'cancelled' }),
  ]
})
afterEach(cleanup)

describe('accounts by bill', () => {
  it('opens a leader on bills 60 or more days late', () => {
    render(<Page />)
    expect(state.listCalls.at(-1)).toMatchObject({ academicYear: '2083', status: 'overdue', dueTo: '2026-09-22' })
    expect(screen.getByText('Old Bill')).toBeTruthy()
  })

  it('opens the accountant on late bills, with Take on the row', () => {
    h.personas = ['accountant']
    render(<Page />)
    expect(state.listCalls.at(-1)?.status).toBe('overdue')
    expect(state.listCalls.at(-1)?.dueTo).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: /takeFor/ }))
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/payments/record', search: { studentId: 's-1', invoiceId: 'old' } }))
  })

  it('gives a vice principal no payment or billing button', () => {
    h.personas = ['vice-principal']
    render(<Page />)
    expect(screen.queryByRole('button', { name: /takeFor|billsList.bill/ })).toBeNull()
  })

  it('says the totals in one sentence whose late figure picks Late', () => {
    render(<Page />)
    expect(screen.getByText(/billsList.band.left/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /billsList.band.late/ }))
    expect(navigate).toHaveBeenCalled()
  })

  it('says a year with no bills is empty, not filtered away', () => {
    state.totals = totals({ count: 0, byStatus: [] })
    state.invoices = []
    render(<Page />)
    expect(screen.queryByText(/match these filters|filtered/i)).toBeNull()
  })

  it('leaves voided bills off every list but Voided', () => {
    state.search = { view: 'bills', preset: 'all' }
    render(<Page />)
    expect(screen.queryByText('Voided Bill')).toBeNull()
    cleanup()
    state.search = { view: 'bills', preset: 'void' }
    render(<Page />)
    expect(state.listCalls.at(-1)?.status).toBe('cancelled')
    expect(screen.getByText('Voided Bill')).toBeTruthy()
  })

  it('searches the year on the server', () => {
    state.search = { view: 'bills', preset: 'all', q: 'Old', month: '2026-10' }
    render(<Page />)
    expect(state.listCalls.at(-1)).toMatchObject({ search: 'Old' })
    expect(state.listCalls.at(-1)?.dueFrom).toBeUndefined()
    expect(loadMore).not.toHaveBeenCalled()
  })

  it('offline with no year read shows the error, never an empty list', () => {
    h.years = { data: undefined, isLoading: false, isError: false, refetch: h.refetchYears }
    render(<Page />)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('a failed read of the years shows the error with Try again, not a skeleton', () => {
    h.years = { data: undefined, isError: true, refetch: h.refetchYears }
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: /try again|retry/i }))
    expect(h.refetchYears).toHaveBeenCalled()
  })

  it('a school with no academic year reads as empty', () => {
    h.years = { data: [], isLoading: false }
    render(<Page />)
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(document.querySelector('[aria-busy="true"]')).toBeNull()
  })
})
