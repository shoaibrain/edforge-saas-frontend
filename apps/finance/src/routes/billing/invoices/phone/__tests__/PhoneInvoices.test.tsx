/**
 * Invoices on a phone (#717 A3, M3): the count and what is still owed, days
 * late amber under 60 and red from 60, and a row that opens the invoice
 * (S13-18). No table, no repeats row.
 *
 * The one data view (#756 §6.5, P4): Status (Issued, Draft, Overdue) and
 * Month in the sheet with a live count of the rows it then shows (OR within a
 * group, AND across), older Late and Drafts links read as chips, and the
 * filtered-empty state.
 *
 * Status also offers Paid, and an older Paid link (`chip` or `status`) opens
 * on the paid invoices with a Paid chip.
 *
 * An overdue invoice's amount is in danger ink (#765, F1 and F3); one
 * not due yet stays in primary ink, and on its side the phone keeps both plain.
 *
 * Upright, the accountant's Invoices is pushed from Today ("‹ Today"), not a
 * root screen; a leader's stays a Finance root place (#777 QA A-2).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../../../test-utils/phone'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import en from '@edforge/i18n/locales/en/payments.json'
import type * as I18n from '@edforge/i18n'
import type * as Abac from '@edforge/abac'
import type * as Channel from '@edforge/config/school-context-channel'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  search: {} as Record<string, unknown>,
  rows: [] as unknown[],
  year: { isLoading: false, isError: false },
  desktopOnly: vi.fn(),
  accountant: false,
  appNavigate: vi.fn(),
  more: false,
  loadMore: vi.fn(),
  feeReads: [] as string[],
  fees: [] as unknown[],
  listFilters: [] as Record<string, unknown>[],
}))

vi.mock('@edforge/abac', async (importOriginal) => ({
  ...(await importOriginal<typeof Abac>()),
  useIsSchoolAccountant: () => h.accountant,
}))
vi.mock('@edforge/config/school-context-channel', async (importOriginal) => ({
  ...(await importOriginal<typeof Channel>()),
  navigateApp: h.appNavigate,
}))

vi.mock('@edforge/finance-services', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isError: false, refetch: vi.fn() }),
  YEAR_INVOICE_PAGE: 50,
  useYearInvoices: h.desktopOnly,
  useYearInvoicePages: h.desktopOnly,
  // The list API (S4-08): the year's pages, with the search the server filters by.
  useInvoicesInfinite: (_s: string, filters: Record<string, unknown>) => (h.listFilters.push(filters), {
    items: h.year.isLoading || h.year.isError ? [] : h.rows,
    isLoading: h.year.isLoading,
    error: h.year.isError ? new Error('nope') : null,
    hasMore: h.more,
    isFetchingNextPage: false,
    loadMore: h.loadMore,
    refetch: vi.fn(),
  }),
  // Read only when a link asks for extra copies of a fee (S3-12): an empty school id is no read.
  useFeeStructures: (schoolId: string) => (h.feeReads.push(schoolId), { data: schoolId ? h.fees : undefined, isLoading: false }),
  useGradingPeriods: h.desktopOnly,
  useDashboardSummary: h.desktopOnly,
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

beforeAll(async () => {
  setPhone()
  const { initI18n } = await vi.importActual<typeof I18n>('@edforge/i18n')
  await initI18n().changeLanguage('en')
})
afterAll(() => resetViewport())
beforeEach(() => {
  cleanup()
  h.navigate.mockReset()
  h.desktopOnly.mockReset()
  h.accountant = false
  h.appNavigate.mockReset()
  h.more = false
  h.loadMore.mockReset()
  h.feeReads = []
  h.fees = []
  h.listFilters = []
  h.search = {}
  h.year = { isLoading: false, isError: false }
  h.rows = [
    inv('0410', 'Bina Rana', '2026-11-10', 1500, 0),
    inv('0397', 'Pratik Sah', '2026-11-01', 4000, 0),
    inv('0388', 'Nisha Bhandari', '2026-11-20', 5500, 5500),
    inv('0420', 'Dev Thapa', '2026-12-10', 3000, 0),
    inv('0421', 'Esha Gurung', '2026-12-15', 2000, 0, { status: 'draft' }),
  ]
})

const navigatedSearch = () => {
  const call = h.navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
  return call.search({})
}

const names = () => screen.queryAllByRole('link').map((a) => a.textContent ?? '')

describe('PhoneInvoices', () => {
  it('a search goes to the list API over the whole year, not only the loaded pages (S4-08)', () => {
    render(<InvoicesPage />)
    expect(h.listFilters.at(-1)).toEqual({ academicYear: '2083' })
    cleanup()
    h.search = { q: 'bina' }
    render(<InvoicesPage />)
    expect(h.listFilters.at(-1)).toEqual({ academicYear: '2083', search: 'bina' })
  })

  it("upright, the accountant's Invoices is pushed from Today: the bar goes back to Today, not Finance (A-2)", async () => {
    h.accountant = true
    const { getPhoneChrome } = await import('@edforge/config/phone-chrome')
    render(<InvoicesPage />)
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed' })
    const back = screen.getByRole('link', { name: 'Today' })
    expect(back).toHaveAttribute('href', '/home')
    expect(screen.queryByRole('link', { name: 'Finance' })).toBeNull()
    fireEvent.click(back)
    expect(h.appNavigate).toHaveBeenCalledWith('/home')
  })

  it("upright, a leader's Invoices stays a root screen with no back", async () => {
    const { getPhoneChrome } = await import('@edforge/config/phone-chrome')
    render(<InvoicesPage />)
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root' })
    expect(screen.queryByRole('link', { name: 'Today' })).toBeNull()
  })

  it('renders the year’s invoices on a phone with what is still owed, and none of the desktop reads', () => {
    render(<InvoicesPage />)
    expect(screen.getByPlaceholderText('Search invoices')).toBeTruthy()
    expect(document.querySelector('table')).toBeNull()
    expect(h.desktopOnly).not.toHaveBeenCalled()
    // Upright the line names the year it counts (#777 QA 6b).
    expect(screen.getByText(/^5 invoices in \S+ · NPR 8,500 still owed on them$/)).toBeTruthy()
    expect(screen.queryByText(/repeat/i)).toBeNull()
    expect(screen.queryByRole('button', { name: /Change month/ })).toBeNull()
  })

  it('shows days late in the late colours: amber under 60 days', () => {
    render(<InvoicesPage />)
    const late = screen.getByText('12 days late')
    expect(late.className).toContain('state-warning-fg')
    expect(screen.getByText('INV-0410 · Grade 5')).toBeTruthy()
    // Its own line, so a narrow phone never cuts the date off.
    expect(screen.getByText('due November 10, 2026')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Nisha Bhandari.*Paid/ })).toBeTruthy()
  })

  it('an overdue amount is in danger ink upright and on its side, one not due yet is not (S13-03)', () => {
    const { unmount } = render(<InvoicesPage />)
    expect(screen.getByText('NPR 1,500').className).toContain('state-danger-fg')
    expect(screen.getByText('NPR 3,000').className).not.toContain('state-danger-fg')
    unmount()
    setLandscapePhone()
    try {
      render(<InvoicesPage />)
      expect(screen.getByText('NPR 1,500').className).toContain('state-danger-fg')
      expect(screen.getByText('12 days late').className).toContain('state-warning-fg')
    } finally {
      setPhone()
    }
  })

  it('red from 60 days late', () => {
    h.rows = [inv('0300', 'Old Debt', '2026-09-01', 2000, 0)]
    h.search = { month: 'all' }
    render(<InvoicesPage />)
    expect(screen.getByText('82 days late').className).toContain('state-danger-fg')
  })

  it('filters by Status and Month in one sheet, counting the rows it then shows', () => {
    render(<InvoicesPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = screen.getByRole('dialog', { name: 'Filters' })
    expect(within(within(sheet).getByRole('group', { name: 'Status' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual(['Issued', 'Draft', 'Late', 'Paid'])
    expect(within(within(sheet).getByRole('radiogroup', { name: 'Month' })).getAllByRole('radio').map((c) => c.textContent)).toEqual(['November 2026', 'December 2026'])
    expect(within(sheet).getByRole('button', { name: 'Show 5 results' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Late' }))
    expect(within(sheet).getByRole('button', { name: 'Show 2 results' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Issued' }))
    expect(within(sheet).getByRole('button', { name: 'Show 3 results' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('radio', { name: 'December 2026' }))
    expect(within(sheet).getByRole('button', { name: 'Show 1 result' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Show 1 result' }))
    expect(navigatedSearch()).toMatchObject({ filters: 'status:overdue,issued;month:2026-12', late: undefined, flag: undefined, month: undefined })
  })

  it('opens an older Late link and a Drafts link on the same rows, each as a chip', () => {
    h.search = { late: true, month: 'all' }
    const { unmount } = render(<InvoicesPage />)
    // Late first, the latest first.
    expect(names().map((n) => n.match(/Pratik Sah|Bina Rana|Nisha|Dev|Esha/)?.[0])).toEqual(['Pratik Sah', 'Bina Rana'])
    expect(screen.getByRole('button', { name: 'Remove filter Late' })).toBeTruthy()
    unmount()
    h.search = { flag: 'drafts' }
    render(<InvoicesPage />)
    expect(names()).toHaveLength(1)
    expect(screen.getByText('Esha Gurung')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Draft' }))
    expect(navigatedSearch()).toMatchObject({ filters: undefined, flag: undefined })
  })

  it('opens an older Paid link with a Paid chip and only the paid invoices', () => {
    for (const search of [{ chip: 'paid' }, { status: 'paid' }]) {
      h.search = search
      const { unmount } = render(<InvoicesPage />)
      expect(names()).toHaveLength(1)
      expect(screen.getByText('Nisha Bhandari')).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Remove filter Paid' })).toBeTruthy()
      unmount()
    }
  })

  it('Show more names the real remainder: 26 invoices show 25 and "Show 1 more" (#777 A-4)', () => {
    h.rows = Array.from({ length: 26 }, (_, i) => inv(String(1000 + i), `Student ${i}`, '2026-11-10', 1000, 0))
    render(<InvoicesPage />)
    expect(screen.queryByRole('button', { name: 'Show 25 more' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show 1 more' }))
    expect(screen.queryByRole('button', { name: /^Show \d+ more$/ })).toBeNull()
  })

  it('opens the overview’s more-than-30-days link with its chip and only those invoices', () => {
    // 4 more than 30 days late, 10 from 1 to 30 days late; today is 2026-11-22.
    h.rows = [
      ...['2026-10-21', '2026-10-01', '2026-09-15', '2026-08-01'].map((d, n) => inv(`9${n}`, `Student Over ${n + 1}`, d, 1000, n === 1 ? 200 : 0)),
      ...Array.from({ length: 10 }, (_, n) => inv(`8${n}`, `Student Under ${n + 1}`, `2026-11-${String(12 + n).padStart(2, '0')}`, 1000, 0)),
    ]
    h.search = { filters: 'status:over30' }
    render(<InvoicesPage />)
    expect(names()).toHaveLength(4)
    expect(names().every((n) => n.includes('Student Over'))).toBe(true)
    expect(screen.getByRole('button', { name: 'Remove filter Late 31+ days' })).toBeTruthy()
  })

  it('a row opens the invoice it shows, not the account (S13-18, #959)', () => {
    render(<InvoicesPage />)
    const row = screen.getByRole('link', { name: /Bina Rana/ })
    expect(row).toHaveAttribute('href', '/finance/invoices/0410')
    fireEvent.click(row)
    expect(h.navigate).toHaveBeenCalledWith({ to: '/invoices/$invoiceId', params: { invoiceId: '0410' } })
  })

  it('says when there are no invoices, when filters leave none, and when they fail to load', () => {
    h.rows = []
    const first = render(<InvoicesPage />)
    expect(screen.getByText(/No invoices fall in/)).toBeTruthy()
    first.unmount()
    h.rows = [inv('0410', 'Bina Rana', '2026-11-10', 1500, 0)]
    h.search = { filters: 'status:draft' }
    const second = render(<InvoicesPage />)
    expect(screen.getByText('No invoices match these filters')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(navigatedSearch()).toMatchObject({ q: undefined, filters: undefined })
    second.unmount()
    h.search = {}
    h.year = { isLoading: false, isError: true }
    render(<InvoicesPage />)
    expect(screen.getByText(en.invoicesMonth.error.title)).toBeTruthy()
  })

  it('shows the first server page at once, says it counts what is loaded, and reads the next page on Show more (NET-3, UI-10)', () => {
    h.more = true
    h.rows = Array.from({ length: 30 }, (_, i) => inv(String(2000 + i), `Student ${i}`, '2026-11-10', 1000, 0))
    render(<InvoicesPage />)
    expect(names()).toHaveLength(25)
    expect(screen.getByText(/30 invoices of 2083 loaded so far/)).toBeTruthy()
    // 5 loaded rows are left, fewer than the next 25: Show more also reads the next cursor page.
    fireEvent.click(screen.getByRole('button', { name: 'Show 25 more' }))
    expect(h.loadMore).toHaveBeenCalledTimes(1)
    expect(names()).toHaveLength(30)
  })

  it('a filter over loaded pages says so and offers the next page (NET-3)', () => {
    h.more = true
    h.search = { filters: 'status:over30' }
    render(<InvoicesPage />)
    expect(screen.getByText(/Filtered over the 5 invoices loaded so far/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Load 50 more invoices' }))
    expect(h.loadMore).toHaveBeenCalledTimes(1)
  })

  describe('extra copies of a fee, by the desktop rule (S3-12, W2-D3)', () => {
    const fee = (id: string, frequency: string) => ({ id, schoolId: 's-1', name: id, feeType: 'admission', frequency, amount: 5000, currency: 'NPR', isActive: true, academicYearId: 'y', academicYear: '2083', gradeLevels: ['5'], taxRate: 0, taxType: 'none', effectiveFrom: '2026-04-14', createdAt: '', updatedAt: '' })
    const line = (feeStructureId: string) => [{ id: `l-${feeStructureId}`, feeStructureId, description: feeStructureId, amount: 5000, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, total: 5000 }]
    beforeEach(() => {
      // The annual admission fee is billed to Bina twice, in two periods: only the once-a-year rule sees the repeat.
      h.rows = [
        inv('0501', 'Bina Rana', '2026-05-10', 5000, 0, { studentId: 'stu-bina', billingPeriod: 'Baisakh', lineItems: line('adm') }),
        inv('0502', 'Bina Rana', '2026-11-10', 5000, 0, { studentId: 'stu-bina', billingPeriod: 'Kartik', lineItems: line('adm') }),
        inv('0503', 'Pratik Sah', '2026-11-01', 4000, 0, { studentId: 'stu-pratik', billingPeriod: 'Kartik', lineItems: line('tui') }),
      ]
      h.fees = [fee('adm', 'annual'), fee('tui', 'monthly')]
    })

    it('reads no fee catalog on an ordinary open', () => {
      render(<InvoicesPage />)
      expect(h.feeReads.every((id) => id === '')).toBe(true)
    })

    it('a same-fee link lists the extra copy the desktop counts, with a chip that clears it', () => {
      h.search = { flag: 'same_fee' }
      render(<InvoicesPage />)
      expect(h.feeReads).toContain('s-1')
      expect(names()).toHaveLength(1)
      expect(names()[0]).toContain('Bina Rana')
      fireEvent.click(screen.getByRole('button', { name: `Remove filter ${en.invoicesMonth.phone.flags.same_fee}` }))
      expect(navigatedSearch()).toMatchObject({ flag: undefined })
    })

    it('a test-records link needs no fee catalog', () => {
      h.rows = [...h.rows, inv('0600', 'Test Student', '2026-11-01', 100, 0)]
      h.search = { flag: 'test' }
      render(<InvoicesPage />)
      expect(h.feeReads.every((id) => id === '')).toBe(true)
      expect(names()).toEqual([expect.stringContaining('Test Student')])
    })
  })
})
