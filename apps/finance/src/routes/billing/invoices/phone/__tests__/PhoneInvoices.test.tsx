/**
 * Invoices on a phone (#717 A3, M3): the month's count and what is still
 * owed, All / Late / Paid, days late amber under 60 and red from 60, and a
 * row that opens the student's account. No table, no repeats row.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetViewport, setPhone } from '../../../../../../../../test-utils/phone'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import en from '@edforge/i18n/locales/en/payments.json'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  search: {} as Record<string, unknown>,
  rows: [] as unknown[],
  year: { isLoading: false, isError: false },
  desktopOnly: vi.fn(),
}))

vi.mock('@edforge/finance-services', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isError: false, refetch: vi.fn() }),
  useYearInvoices: () => ({ data: h.rows, ...h.year, isSuccess: !h.year.isError, refetch: vi.fn() }),
  useFeeStructures: h.desktopOnly,
  useGradingPeriods: h.desktopOnly,
  useInvoicesInfinite: h.desktopOnly,
  useExportInvoicesCsv: h.desktopOnly,
}))
vi.mock('../../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }) }))
vi.mock('../../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', locale: 'en-US', calendarSystem: 'gregorian', numberFormat: 'south_asian', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate, useSearch: () => h.search }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const plural = typeof options.count === 'number' ? parent[`${leaf}_${options.count === 1 ? 'one' : 'other'}`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

import InvoicesPage from '../../index'

const inv = (id: string, name: string, due: string, total: number, paid: number, extra: Record<string, unknown> = {}) => ({
  id, invoiceNumber: `INV-${id}`, studentId: `stu-${id}`, studentName: name, gradeLevel: '5', status: paid >= total ? 'paid' : paid > 0 ? 'partially_paid' : 'issued',
  issuedDate: '2026-11-01', dueDate: due, grandTotal: total, amountPaid: paid, amountDue: total - paid, lineItems: [], academicYear: '2083', createdAt: '2026-11-01T00:00:00Z', ...extra,
})

beforeAll(() => setPhone())
afterAll(() => resetViewport())
beforeEach(() => {
  cleanup()
  h.navigate.mockReset()
  h.desktopOnly.mockReset()
  h.search = {}
  h.year = { isLoading: false, isError: false }
  h.rows = [
    inv('0410', 'Bina Rana', '2026-11-10', 1500, 0),
    inv('0397', 'Pratik Sah', '2026-11-01', 4000, 0),
    inv('0388', 'Nisha Bhandari', '2026-11-20', 5500, 5500),
  ]
})

const navigatedSearch = () => {
  const call = h.navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
  return call.search({})
}

describe('PhoneInvoices', () => {
  it('renders the phone list with the month summary, and none of the desktop reads', () => {
    render(<InvoicesPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Invoices' })).toBeTruthy()
    expect(document.querySelector('table')).toBeNull()
    expect(h.desktopOnly).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /Change month, now Due in November 2026/ })).toBeTruthy()
    expect(screen.getByText(/3 invoices · NPR .* still owed/)).toBeTruthy()
    expect(screen.queryByText(/repeat/i)).toBeNull()
  })

  it('shows days late in the late colours: amber under 60 days', () => {
    render(<InvoicesPage />)
    const late = screen.getByText('12 days late')
    expect(late.className).toContain('state-warning-fg')
    expect(screen.getByText(/INV-0410 · Grade 5 · due November 10, 2026/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Nisha Bhandari.*Paid/ })).toBeTruthy()
  })

  it('red from 60 days late', () => {
    h.rows = [inv('0300', 'Old Debt', '2026-09-01', 2000, 0)]
    h.search = { month: 'all' }
    render(<InvoicesPage />)
    expect(screen.getByText('82 days late').className).toContain('state-danger-fg')
  })

  it('Late narrows the list through the URL', () => {
    render(<InvoicesPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Late · 2' }))
    expect(navigatedSearch()).toMatchObject({ late: true, chip: undefined })
  })

  it("a row opens the student's account", () => {
    render(<InvoicesPage />)
    fireEvent.click(screen.getByRole('link', { name: /Bina Rana/ }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts/$studentId', params: { studentId: 'stu-0410' }, state: expect.any(Function) })
    expect(h.navigate.mock.lastCall?.[0].state({})).toEqual({ studentName: 'Bina Rana' })
  })

  it('says when nothing falls in the month, and when the invoices fail to load', () => {
    h.rows = []
    const { unmount } = render(<InvoicesPage />)
    expect(screen.getByText(/No invoices fall in November/)).toBeTruthy()
    unmount()
    h.year = { isLoading: false, isError: true }
    render(<InvoicesPage />)
    expect(screen.getByText(en.invoicesMonth.error.title)).toBeTruthy()
  })
})
