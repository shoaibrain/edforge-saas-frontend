/**
 * Collections: a failed read never shows a figure, a part the server does not
 * send is left out, and a fee the server did not narrow is never shown under
 * that fee's name.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type * as Ui from '@edforge/ui'
import en from '@edforge/i18n/locales/en/payments.json'
import { classRows, monthsOut, type CollectionsSummary } from '../model'
import { CollectionsPage } from '../CollectionsPage'

const month = (m: string, billed: number, paid: number) => ({ month: m, startDate: `${m}-01`, endDate: `${m}-28`, billed, paidOnBills: paid, moneyIn: paid, payments: 1, byMethod: { cash: 0, bank: 0, cheque: 0, wallet: 0 } })
const SUMMARY = {
  totalInvoiced: 1000,
  outstanding: 300,
  months: [month('2026-11', 500, 500), month('2026-12', 500, 200)],
  stillOutByMonth: [{ month: '2026-12', bills: 3, daysLate: 11 }],
  byGradeLevel: [{ gradeLevel: '9', totalInvoiced: 600, outstanding: 100 }, { gradeLevel: '10', totalInvoiced: 400, outstanding: 200 }],
  paymentsByGatewayAmount: { cash: 100, bank_transfer: 600 },
  byFeeType: [{ feeType: 'tuition' }, { feeType: 'transport' }],
} as unknown as CollectionsSummary

const h = vi.hoisted(() => ({ summary: undefined as unknown, failed: false, navigate: vi.fn(), download: vi.fn(), narrowed: undefined as unknown, phone: false, terms: [] as unknown[] }))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ getQueriesData: () => [[['schools', 't'], [{ id: 's', name: 'Alder Ridge School' }]]] }) }))
vi.mock('../../../billing/audit/audit-export', () => ({ downloadCsv: h.download }))
vi.mock('@edforge/finance-services', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2026-27', isCurrent: true }], isSuccess: true, isError: false, refetch: vi.fn() }),
  useGradingPeriods: () => ({ data: h.terms }),
  useDashboardSummary: (_s: string, f: { feeType?: string }) => ({ data: h.failed ? undefined : f.feeType && h.narrowed ? h.narrowed : h.summary, isError: h.failed, refetch: vi.fn() }),
}))
vi.mock('../../../billing/audit/AuditExportDialog', () => ({ AuditExportDialog: ({ schoolId }: { schoolId: string }) => <div role="dialog">audit for {schoolId}</div> }))
vi.mock('@edforge/abac', () => ({ useFinanceFlag: () => true }))
vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<typeof Ui>()), useIsPhone: () => h.phone }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({ currency: 'USD', timezone: 'America/Denver', calendarSystem: 'gregorian', numberFormat: 'western', locale: 'en-US' }),
}))
vi.mock('../../../../hooks/useYearLabel', () => ({ useYearLabel: () => ({ label: () => '2026–27', options: () => [] }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, o: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((n, p) => ((n?.[p] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const text = (typeof o.count === 'number' ? parent[`${leaf}_${o.count === 1 ? 'one' : 'other'}`] : parent[leaf]) as unknown
    return typeof text === 'string' ? text.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(o[n])) : key
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }), normalizePlatformLanguage: (l: string) => l }
})

beforeEach(() => {
  h.summary = SUMMARY
  h.failed = false
  h.phone = false
  h.terms = []
  h.navigate.mockReset()
  h.download.mockReset()
  h.narrowed = undefined
})
afterEach(cleanup)

describe('the model', () => {
  it('says what is still out of each month’s bills', () => {
    expect(monthsOut(SUMMARY)!.map((m) => [m.out, m.bills])).toEqual([[0, null], [300, 3]])
  })
  it('lists grades with money out, most first, when there are no sections', () => {
    expect(classRows(SUMMARY).map((r) => r.grade)).toEqual(['10', '9'])
  })
})

/** Export always holds the audit; the report's file is only there with figures to put in it. */
function expectNoFile() {
  fireEvent.click(screen.getByRole('button', { name: 'Export' }))
  expect(screen.queryByRole('menuitem', { name: /This report/ })).toBeNull()
}

const chooseFee = (name: RegExp) => {
  fireEvent.click(screen.getByRole('button', { name: /^Fee:/ }))
  fireEvent.click(screen.getByRole('option', { name }))
}

describe('the page', () => {
  it('leads with what is still out and opens a class’s accounts', () => {
    render(<CollectionsPage />)
    expect(screen.getAllByText('$300 of this year’s bills is still out.').length).toBeGreaterThan(0)
    expect(screen.getAllByText('3 bills').length).toBeGreaterThan(0)
    fireEvent.click(document.querySelector('[data-row-id="10|"]')!)
    expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts', search: { grade: '10' } })
    expect(screen.queryByRole('button', { name: /^Fee:/ })).toBeNull()
  })

  it('saves the report in one tap on a phone, with no menu and no print', () => {
    h.phone = true
    render(<CollectionsPage />)
    expect(screen.queryByRole('button', { name: 'Print' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    expect(h.download).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('says how most of it arrives, in the school’s money', () => {
    render(<CollectionsPage />)
    expect(screen.getByText('Most of it arrives by bank transfer. Cash is 14 in every 100 dollars.')).toBeTruthy()
  })

  it('shows the whole year’s classes on a phone, with no filters', () => {
    h.phone = true
    h.terms = [{ termId: 't1', name: 'Term 1', startDate: '2000-01-01', endDate: '2000-03-01' }, { termId: 't2', name: 'Term 2', startDate: '2000-03-02', endDate: '2999-01-01' }]
    h.summary = { ...SUMMARY, notDueByFee: [], bySection: [{ gradeLevel: '9', section: 'A', totalInvoiced: 600, outstanding: 100 }] }
    render(<CollectionsPage />)
    expect(screen.queryByRole('button', { name: /^Fee:/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Term 2' })).toBeNull()
    expect(document.querySelector('[data-row-id="9|A"]')).not.toBeNull()
  })

  it('shows no figure when the read fails', () => {
    h.failed = true
    render(<CollectionsPage />)
    expect(screen.getByText('The figures didn’t load.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('$')
  })

  it('never calls a school paid up on an answer without totals', () => {
    h.summary = { invoicesByStatus: {} }
    render(<CollectionsPage />)
    expect(screen.getByText('The figures didn’t load.')).toBeTruthy()
    expect(screen.queryByText('Every bill of this year is paid.')).toBeNull()
  })

  it('states no total, no “paid” and offers no file when the read stopped short', () => {
    h.summary = { ...SUMMARY, truncated: true, outstanding: 0 }
    render(<CollectionsPage />)
    expect(screen.getByText('There are too many records to read at once, so no totals can be shown here.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('$')
    expect(document.body.textContent).not.toContain('paid')
    expectNoFile()
    expect(screen.queryByRole('button', { name: 'Print' })).toBeNull()
  })

  it('shows no class figures and no file for one fee when that read stopped short', () => {
    h.summary = { ...SUMMARY, notDueByFee: [], bySection: [{ gradeLevel: '9', section: 'A', totalInvoiced: 600, outstanding: 100 }] }
    h.narrowed = { ...(h.summary as object), truncated: true, bySectionFeeType: 'transport' }
    render(<CollectionsPage />)
    chooseFee(/transport/i)
    expect(screen.getByText('There are too many records to read at once, so no totals can be shown here.')).toBeTruthy()
    expect(document.querySelector('[data-row-id]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    expect(screen.getByRole('menuitem', { name: /This report/ })).toHaveAttribute('aria-disabled', 'true')
    expect(document.querySelector('[data-print-sheet]')).toBeNull()
  })

  it('says which months the money is from only when the months add up to it', () => {
    const paid = [month('2026-09', 500, 500), month('2026-10', 500, 500)]
    h.summary = { ...SUMMARY, totalInvoiced: 2000, outstanding: 500, months: [...paid, month('2026-11', 500, 300), month('2026-12', 500, 200)] }
    render(<CollectionsPage />)
    expect(screen.getAllByText('$500 of this year’s bills is still out, all of it from November to December. September to October are paid in full.').length).toBeGreaterThan(0)
    cleanup()
    h.summary = { ...SUMMARY, outstanding: 900 }
    render(<CollectionsPage />)
    expect(screen.getAllByText('$900 of this year’s bills is still out.').length).toBeGreaterThan(0)
  })

  it('never shows every fee’s figures under one fee’s name', () => {
    h.summary = { ...SUMMARY, notDueByFee: [], bySection: [{ gradeLevel: '9', section: 'A', totalInvoiced: 600, outstanding: 100 }] }
    render(<CollectionsPage />)
    chooseFee(/transport/i)
    expect(screen.getByText('This fee can’t be shown on its own yet.')).toBeTruthy()
  })
  it('puts the screen’s own words and figures in the file, with the school and the date', () => {
    render(<CollectionsPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'This report' }))
    const [csv, name] = h.download.mock.calls[0]!
    for (const text of ['Alder Ridge School', 'As of ', '$300 of this year’s bills is still out.', 'Dec,$300,3,11', 'Bank transfer,$600', 'Grade 10']) expect(csv).toContain(text)
    expect(name).toMatch(/^collections-\d{4}-\d{2}-\d{2}\.csv$/)
  })

  it('prints with the school’s name, and offers neither print nor a file when the read fails', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    render(<CollectionsPage />)
    const sheet = document.querySelector('[data-print-sheet]')!
    for (const text of ['Alder Ridge School', 'As of ', '$1,000', '$300', 'Grade 10']) expect(sheet.textContent).toContain(text)
    fireEvent.click(screen.getByRole('button', { name: 'Print' }))
    expect(print).toHaveBeenCalled()
    cleanup()
    h.failed = true
    render(<CollectionsPage />)
    expect(screen.queryByRole('button', { name: 'Print' })).toBeNull()
    expectNoFile()
  })
})

describe('Export', () => {
  const open = () => fireEvent.click(screen.getByRole('button', { name: 'Export' }))

  it('offers the report or the audit', () => {
    render(<CollectionsPage />)
    open()
    expect(screen.getByRole('menuitem', { name: 'This report' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Audit log' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('audit for s')
  })

  it('still offers the audit when the report didn’t load', () => {
    h.failed = true
    render(<CollectionsPage />)
    open()
    expect(screen.queryByRole('menuitem', { name: 'This report' })).toBeNull()
    expect(screen.getByRole('menuitem', { name: 'Audit log' })).toBeInTheDocument()
  })
})
