/**
 * Student accounts on the desktop (S4-07): the server's page of who owes,
 * most first; chips that the list API filters, with the summary's counts;
 * a search goes to the server; grade narrows the loaded pages and says so;
 * the quick look reads its child's open invoices and opens the account; the
 * headline is the owed model's.
 */
import type * as OwedModule from '../../../../../../../packages/finance-services/src/utils/owed'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Page from '../index'
import { paritySummary } from '../../../../../../../test-utils/fixtures/parity-school'

/** The parity school's year summary: owed 2.00 crore = not due 1.686 crore + late 31.4 lakh. */
const PARITY_SUMMARY = () => paritySummary() as Record<string, unknown>
const ACCOUNTS = [
  { id: 'a2', studentId: 'aaisha', schoolId: 's', studentName: 'Aaisha Kent', gradeLevel: '2', balance: 57388.87, overdueAmount: 0, totalPaid: 4000, lastPaymentDate: '2026-11-13', createdAt: '', updatedAt: '' },
  { id: 'a1', studentId: 'aahil', schoolId: 's', studentName: 'Aahil Ansel', gradeLevel: '3', balance: 93200, overdueAmount: 93200, totalPaid: 47500, lastPaymentDate: '2026-11-20', createdAt: '', updatedAt: '' },
  { id: 'a4', studentId: 'rita', schoolId: 's', studentName: 'Rita Gurung', gradeLevel: '4', balance: 9000, openingBalanceRemaining: 9000, totalPaid: 0, lastPaymentDate: null, createdAt: '', updatedAt: '' },
]
const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  search: {} as Record<string, unknown>,
  dashboard: {} as Record<string, unknown>,
  listArgs: [] as unknown[][],
  hasMore: false,
  items: null as unknown[] | null,
  loadMore: vi.fn(),
  payablesArgs: [] as unknown[][],
  summaryArgs: [] as unknown[][],
}))

vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../../packages/finance-services/src/utils/owed')),
  useCreateCollectionNote: () => ({ mutateAsync: vi.fn() }),
  useStudentAccountsInfinite: (...args: unknown[]) => {
    h.listArgs.push(args)
    return { items: h.items ?? ACCOUNTS, isLoading: false, error: null, hasMore: h.hasMore, loadMore: h.loadMore, isFetchingNextPage: false, refetch: vi.fn() }
  },
  useStudentAccountSummary: (...args: unknown[]) => (h.summaryArgs.push(args), { data: { totalAccounts: 40, accountsWithBalance: 12, accountsFullyPaid: 20, totalOutstanding: 1, totalPaid: 0, truncated: false } }),
  useAccountFamilies: () => ({ items: [], isLoading: false, hasMore: false, isFetchingNextPage: false, partial: false, loadMore: vi.fn() }),
  useDashboardSummary: () => ({ data: h.dashboard }),
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }] }),
  useStudentPayables: (...args: unknown[]) => {
    h.payablesArgs.push(args)
    return { isSuccess: true, data: { openInvoices: [{ id: 'i1', invoiceNumber: 'INV-0004', studentId: 'aahil', status: 'overdue', dueDate: '2026-05-15', amountDue: 93200 }], previousBalanceRemaining: 0, billedFees: [], account: null } }
  },
  useStudentFamily: () => ({ data: { family: { id: 'f', name: 'Ansel' }, siblings: [] } }),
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
  h.loadMore.mockReset()
  h.search = {}
  h.dashboard = PARITY_SUMMARY()
  h.listArgs = []
  h.payablesArgs = []
  h.summaryArgs = []
  h.hasMore = false
  h.items = null
})
afterEach(cleanup)

const rows = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent ?? '')

describe('Student accounts', () => {
  it("lists the server's page of who owes, most owed first, with paisa only where there are any", () => {
    render(<Page />)
    expect(h.listArgs[0]).toEqual(['s', { hasOutstandingBalance: true, enrollment: 'active' }])
    expect(rows()).toHaveLength(3)
    expect(rows()[0]).toContain('Aahil Ansel')
    expect(screen.getAllByText(/57,388\.87/).length).toBeGreaterThan(0)
  })

  it('shows what is overdue when the server says, not due when nothing is, and a dash when it does not say', () => {
    render(<Page />)
    const cells = screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[2].textContent ?? '')
    expect(cells[0]).toMatch(/accountsList\.phone\.overdueAmount:\{"amount":"[^"]*93,200/)
    expect(cells[1]).toBe('accountsList.table.notDue')
    expect(cells[2]).toBe('—')
  })

  it('takes owed from the owed model and the children who owe from the accounts summary (S3-08, L-1)', () => {
    render(<Page />)
    expect(document.querySelector('[data-testid="figure-owed"]')?.getAttribute('data-value')).toBe('20000000')
    expect(screen.getByText(/accountsList\.owed\.unit:\{"count":12,"total":40\}/)).toBeInTheDocument()
  })

  it('shows no owed figure, and says why, when the summary parts disagree', () => {
    h.dashboard = { ...h.dashboard, outstanding: 1 }
    render(<Page />)
    expect(document.querySelector('[data-testid="figure-owed"]')).toBeNull()
    expect(screen.getByText('overviewPage.owedModel.mismatch')).toBeInTheDocument()
  })

  it("counts the chips from the accounts summary, never the rows loaded", () => {
    render(<Page />)
    const chips = screen.getByRole('group', { name: 'accountsList.chips.label' })
    expect(within(chips).getByRole('button', { name: /accountsList\.chips\.owes 12/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(chips).getByRole('button', { name: /accountsList\.chips\.all 40/ })).toBeInTheDocument()
  })

  it('Late asks the server for its ranking with who to call, keeps its order, and counts nothing (R4B-5)', () => {
    h.search = { chip: 'late' }
    render(<Page />)
    expect(h.listArgs[0]).toEqual(['s', { sort: 'daysLate', include: 'payerContact', enrollment: 'active' }])
    const chips = screen.getByRole('group', { name: 'accountsList.chips.label' })
    expect(within(chips).getByRole('button', { name: 'accountsList.chips.late' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('columnheader', { name: 'accountsList.contact.label' })).toBeInTheDocument()
  })

  it('a search goes to the server over every account', () => {
    h.search = { q: 'aadesh' }
    render(<Page />)
    expect(h.listArgs[0]).toEqual(['s', { search: 'aadesh' }])
    expect(screen.getByText('accountsList.showing.search')).toBeInTheDocument()
  })

  it('All reads every account; a chip writes the URL', () => {
    h.search = { chip: 'all' }
    render(<Page />)
    expect(h.listArgs[0]).toEqual(['s', { enrollment: 'active' }])
    fireEvent.click(screen.getByRole('button', { name: /accountsList\.chips\.owes/ }))
    expect(h.navigate.mock.calls[0][0].search({})).toMatchObject({ chip: undefined })
  })

  it('defaults to enrolled students: the list and the summary both ask for enrollment=active (B-5)', () => {
    render(<Page />)
    expect(h.summaryArgs[0]).toEqual(['s', { enrollment: 'active' }])
    expect(screen.getByRole('button', { name: /accountsList\.toolbar\.status/ })).toHaveTextContent('accountsList.toolbar.enrolled')
  })

  it('Any status drops the filter on the list and the summary, and Status writes the URL', () => {
    h.search = { status: 'all' }
    render(<Page />)
    expect(h.listArgs[0]).toEqual(['s', { hasOutstandingBalance: true }])
    expect(h.summaryArgs[0]).toEqual(['s', undefined])
    expect(screen.getByRole('button', { name: /accountsList\.toolbar\.status/ })).toHaveTextContent('accountsList.toolbar.anyStatus')
  })

  it("names a student's status on the row when it is not active", () => {
    ACCOUNTS[2] = { ...ACCOUNTS[2], studentStatus: 'withdrawn' } as unknown as (typeof ACCOUNTS)[number]
    try {
      render(<Page />)
      expect(screen.getByText(/accountsList\.studentStatus\.withdrawn/)).toBeInTheDocument()
      expect(screen.queryByText(/accountsList\.studentStatus\.active/)).toBeNull()
    } finally {
      ACCOUNTS[2] = { ...ACCOUNTS[2], studentStatus: undefined } as unknown as (typeof ACCOUNTS)[number]
    }
  })

  it('a grade narrows the loaded pages and says so while more are left to load', () => {
    h.search = { grade: '3' }
    h.hasMore = true
    render(<Page />)
    expect(rows()).toHaveLength(1)
    expect(screen.getByText(/accountsList\.phone\.filteredLoadedNoTotal:\{"loaded":"3"\}/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /accountsList\.phone\.loadMore/ }))
    expect(h.loadMore).toHaveBeenCalled()
  })

  it('says how many of the total are loaded, and Export waits until every row is', () => {
    h.hasMore = true
    render(<Page />)
    expect(screen.getByText(/accountsList\.footer\.range:\{"from":"1","to":"3","total":"12"\}/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'accountsList.export' })).toBeDisabled()
  })

  it("the quick look reads only its child's open invoices, shows the oldest and opens the account", () => {
    h.search = { sel: 'aahil' }
    render(<Page />)
    expect(h.payablesArgs.every((a) => a[1] === 'aahil')).toBe(true)
    expect(screen.getByRole('link', { name: 'INV-0004' })).toHaveAttribute('href', '/invoices/i1')
    fireEvent.click(screen.getByRole('button', { name: 'accountsList.quick.open' }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts/$studentId', params: { studentId: 'aahil' } })
  })

  it('shows previous dues (the carried-forward balance) inside what the child owes', () => {
    render(<Page />)
    expect(screen.getByText(/accountsList\.table\.inclPrevious:\{"amount":"[^"]*9,000/)).toBeInTheDocument()
  })
})

describe('pages left and nothing found', () => {
  it('says none found yet, not that nobody matches, and offers the next page', () => {
    h.items = []
    h.hasMore = true
    render(<Page />)
    expect(screen.getByText('accountsList.empty.soFar')).toBeTruthy()
    expect(screen.queryByText(/accountsList\.empty\.(none|filtered|noneLate)/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /accountsList\.phone\.loadMore/ }))
    expect(h.loadMore).toHaveBeenCalled()
  })
})
