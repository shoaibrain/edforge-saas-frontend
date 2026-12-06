/**
 * Student accounts: who owes, most first; chips, search and grade from the
 * URL; the quick look with the oldest invoice and Open account; the headline
 * from the server summary when it is whole.
 */
import type * as OwedModule from '../../../../../../../packages/finance-services/src/utils/owed'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Page from '../index'
import { paritySummary } from '../../../../../../../test-utils/fixtures/parity-school'

/** The parity school's year summary: owed 2.00 crore = not due 1.686 crore + late 31.4 lakh. */
const PARITY_SUMMARY = () => paritySummary() as Record<string, unknown>
const h = vi.hoisted(() => ({ navigate: vi.fn(), search: {} as Record<string, unknown>, dashboard: {} as Record<string, unknown> }))
const ACCOUNTS = [
  { id: 'a1', studentId: 'aahil', schoolId: 's', studentName: 'Aahil Ansari', gradeLevel: '3', balance: 93200, totalPaid: 47500, lastPaymentDate: '2026-11-20', createdAt: '', updatedAt: '' },
  { id: 'a2', studentId: 'aaisha', schoolId: 's', studentName: 'Aaisha Khatun', gradeLevel: '2', balance: 57388.87, totalPaid: 4000, lastPaymentDate: '2026-11-13', createdAt: '', updatedAt: '' },
  { id: 'a4', studentId: 'rita', schoolId: 's', studentName: 'Rita Gurung', gradeLevel: '4', balance: 9000, openingBalanceRemaining: 9000, totalPaid: 0, lastPaymentDate: null, createdAt: '', updatedAt: '' },
  { id: 'a3', studentId: 'aadesh', schoolId: 's', studentName: 'Aadesh Chaudhary', gradeLevel: '3', balance: 0, totalPaid: 149200, lastPaymentDate: '2026-11-15', createdAt: '', updatedAt: '' },
]
const INVOICES = [
  { id: 'i1', invoiceNumber: 'INV-0004', studentId: 'aahil', status: 'overdue', dueDate: '2026-05-15', amountDue: 93200, amountPaid: 0, grandTotal: 93200, lineItems: [] },
]

vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../../packages/finance-services/src/utils/owed')),
  useSchoolStudentAccounts: () => ({ data: ACCOUNTS, isSuccess: true, isError: false }),
  useDashboardSummary: () => ({ data: h.dashboard }),
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }] }),
  useYearInvoices: () => ({ data: INVOICES, isSuccess: true, isError: false }),
  useSchoolOpenInvoices: () => ({ data: INVOICES, isSuccess: true, isError: false }),
  useSchoolAgreements: () => ({ data: { items: [] } }),
  useFeeStructures: () => ({ data: [] }),
  useStudentFamily: () => ({ data: { family: { id: 'f', name: 'Ansari' }, siblings: [] } }),
}))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-21' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => h.search,
  Link: ({ children, className, to, params }: { children: React.ReactNode; className?: string; to: string; params?: Record<string, string> }) => {
    let href = to
    for (const [k, v] of Object.entries(params ?? {})) href = href.replace(`$${k}`, v)
    return <a href={href} className={className}>{children}</a>
  },
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

beforeEach(() => {
  h.navigate.mockReset()
  h.search = {}
  h.dashboard = PARITY_SUMMARY()
})
afterEach(cleanup)

const rows = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent ?? '')

describe('Student accounts', () => {
  it('lists the children who owe, most owed first, with paisa only where there are any', () => {
    render(<Page />)
    expect(rows()).toHaveLength(3)
    expect(rows()[0]).toContain('Aahil Ansari')
    expect(screen.getAllByText(/57,388\.87/).length).toBeGreaterThan(0)
  })

  it('takes owed from the owed model, the figure Finance and Today show, and counts children from the rows (S3-08, L-1)', () => {
    render(<Page />)
    expect(screen.getAllByText(/2,00,00,000/).length).toBeGreaterThan(0)
    expect(screen.getByText(/accountsList\.owed\.unit:\{"count":3,"total":4\}/)).toBeInTheDocument()
  })

  it('shows no owed figure, and says why, when the summary parts disagree', () => {
    h.dashboard = { ...h.dashboard, outstanding: 1 }
    render(<Page />)
    expect(screen.queryByText(/2,00,00,000/)).toBeNull()
    expect(screen.getByText('overviewPage.owedModel.mismatch')).toBeInTheDocument()
  })

  it('a search reaches an account the chip hides', () => {
    h.search = { q: 'chaudhary' }
    render(<Page />)
    expect(rows()).toEqual([expect.stringContaining('Aadesh Chaudhary')])
  })

  it('a chip writes the URL', () => {
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: /accountsList\.chips\.clear/ }))
    const patch = h.navigate.mock.calls[0][0].search({})
    expect(patch).toMatchObject({ chip: 'clear' })
  })

  it('the quick look shows the oldest invoice and opens the account', () => {
    h.search = { sel: 'aahil' }
    render(<Page />)
    expect(screen.getByRole('link', { name: 'INV-0004' })).toHaveAttribute('href', '/invoices/i1')
    fireEvent.click(screen.getByRole('button', { name: 'accountsList.quick.open' }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts/$studentId', params: { studentId: 'aahil' } })
  })

  it('shows previous dues (the carried-forward balance) inside what the child owes, also beside the quick look', () => {
    h.search = { sel: 'aahil' }
    render(<Page />)
    const rita = screen.getAllByRole('row').find((r) => r.textContent?.includes('Rita Gurung'))!
    expect(rita).toHaveTextContent(/accountsList\.table\.inclPrevious:\{"amount":"[^"]*9,000/)
    expect(rita).toHaveTextContent('accountsList.table.previousOnly')
  })

  it('ranks the grades with the most late money, not every grade', () => {
    render(<Page />)
    const list = screen.getByRole('list', { name: 'accountsList.grades.label' })
    expect(within(list).getAllByRole('button').length).toBeLessThanOrEqual(4)
    // Aahil's 93,200 late puts his grade first.
    expect(within(list).getAllByRole('button')[0].getAttribute('aria-label')).toMatch(/"late":"[^"]*93,200"/)
  })
})
