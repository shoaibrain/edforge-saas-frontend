/**
 * Accounts (design 2.0): each role opens on its late preset from the server's
 * ranking; All pages every account; a search goes to the server; grade narrows
 * the loaded rows and says so; the quick look reads its child's open invoices;
 * the headline is the owed model's figure.
 */
import type * as OwedModule from '../../../../../../../packages/finance-services/src/utils/owed'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Page from '../index'
import { paritySummary } from '../../../../../../../test-utils/fixtures/parity-school'

/** The parity school's year summary: owed 2.00 crore = not due 1.686 crore + late 31.4 lakh. */
const PARITY_SUMMARY = () => paritySummary() as Record<string, unknown>
const ACCOUNTS = [
  { id: 'a2', daysLate: 40, studentId: 'aaisha', schoolId: 's', studentName: 'Aaisha Kent', gradeLevel: '2', balance: 57388.87, overdueAmount: 0, totalPaid: 4000, lastPaymentDate: '2026-11-13', createdAt: '', updatedAt: '' },
  { id: 'a1', daysLate: 90, payerContact: { name: 'Sita Ansel', phone: '+977 980-000', source: 'contact' }, studentId: 'aahil', schoolId: 's', studentName: 'Aahil Ansel', gradeLevel: '3', balance: 93200, overdueAmount: 93200, totalPaid: 47500, lastPaymentDate: '2026-11-20', createdAt: '', updatedAt: '' },
  { id: 'a4', daysLate: 75, payerContact: null, studentId: 'rita', schoolId: 's', studentName: 'Rita Gurung', gradeLevel: '4', balance: 9000, openingBalanceRemaining: 9000, totalPaid: 0, lastPaymentDate: null, createdAt: '', updatedAt: '' },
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
  personas: ['admin'] as string[],
  summaryArgs: [] as unknown[][],
  contract: false,
  phone: false,
  canViewStudents: true,
  owing: 12,
}))

vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../../packages/finance-services/src/utils/owed')),
  useCreateCollectionNote: () => ({ mutateAsync: vi.fn() }),
  useStudentAccountsInfinite: (...args: unknown[]) => {
    h.listArgs.push(args)
    return { items: h.items ?? ACCOUNTS, isLoading: false, error: null, hasMore: h.hasMore, loadMore: h.loadMore, isFetchingNextPage: false, refetch: vi.fn() }
  },
  useStudentAccountSummary: (...args: unknown[]) => (h.summaryArgs.push(args), { data: { totalAccounts: 40, accountsWithBalance: h.owing, accountsFullyPaid: 20, totalOutstanding: 1, totalPaid: 0, truncated: false } }),
  useAccountFamilies: () => ({ items: [], isLoading: false, hasMore: false, isFetchingNextPage: false, partial: false, loadMore: vi.fn() }),
  useDashboardSummary: () => ({ data: h.dashboard }),
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }] }),
  useStudentPayables: (...args: unknown[]) => {
    h.payablesArgs.push(args)
    return { isSuccess: true, data: { openInvoices: [{ id: 'i1', invoiceNumber: 'INV-0004', studentId: 'aahil', status: 'overdue', dueDate: '2026-05-15', amountDue: 93200 }], previousBalanceRemaining: 0, billedFees: [], account: null } }
  },
  useStudentFamily: () => ({ data: { family: { id: 'f', name: 'Ansel' }, siblings: [] } }),
  useChildReach: () => () => 'allowed',
}))
vi.mock('@edforge/abac', () => ({ usePersonas: () => h.personas, useFinanceFlag: () => h.contract, usePermission: (_action: string, resource: string) => resource !== 'students' || h.canViewStudents, useIsSchoolAccountant: () => h.personas.includes('accountant') }))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<object>()), useIsPhone: () => h.phone }))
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
  h.dashboard = { ...PARITY_SUMMARY(), studentsOwing: 14 }
  h.listArgs = []
  h.payablesArgs = []
  h.summaryArgs = []
  h.hasMore = false
  h.items = null
  h.personas = ['admin']
  h.contract = false
  h.phone = false
  h.canViewStudents = true
  h.items = null
  h.owing = 12
})
afterEach(cleanup)

const shown = () => ['Aaisha Kent', 'Aahil Ansel', 'Rita Gurung'].filter((n) => screen.queryAllByText(n).length > 0)
const listCalls = () => h.listArgs.filter((a) => a[0] === 's').map((a) => a[1])

describe('the ways in from Accounts', () => {
  const link = (name: string) => screen.queryByRole('link', { name })

  it.each([false, true])('links Students for whoever may see them, and nobody else (phone: %s)', (phone) => {
    h.phone = phone
    render(<Page />)
    expect(link('accountsList.students')).toHaveAttribute('href', '/academics/students')
    cleanup()
    h.canViewStudents = false
    render(<Page />)
    expect(link('accountsList.students')).toBeNull()
  })

  it.each([false, true])('gives an accountant the money pages they have no place for, and nobody else (phone: %s)', (phone) => {
    h.phone = phone
    render(<Page />)
    expect(link('overviewPage.hero.links.invoices')).toBeNull()
    cleanup()
    h.personas = ['accountant']
    render(<Page />)
    for (const [name, href] of [['invoices', '/finance/accounts?view=bills'], ['agreements', '/finance/agreements'], ['discounts', '/finance/configuration/discount-rules']]) {
      expect(link(`overviewPage.hero.links.${name}`)).toHaveAttribute('href', href)
    }
  })
})

describe('Accounts', () => {
  it('a leader opens on 60 days or more late, from one read of the ranking', () => {
    render(<Page />)
    expect(listCalls()[0]).toEqual({ sort: 'daysLate', late: true, include: 'payerContact', enrollment: 'active' })
    expect(shown()).toEqual(['Aahil Ansel', 'Rita Gurung'])
    expect(screen.queryByText('Sita Ansel')).toBeNull()
  })

  it('with the contract on, the late presets read the list that carries follow-up, in either order', () => {
    h.contract = true
    render(<Page />)
    expect(listCalls()[0]).toEqual({ sort: 'followUp', late: true, include: 'payerContact', enrollment: 'active' })
    cleanup()
    h.listArgs = []
    h.search = { order: 'amount' }
    render(<Page />)
    expect(listCalls()[0]).toEqual({ sort: 'owed', late: true, include: 'payerContact', enrollment: 'active' })
  })

  it('the accountant opens on 30 days or more late, and can call the parent from the quick look', () => {
    h.personas = ['accountant']
    h.search = { sel: 'aahil' }
    render(<Page />)
    expect(shown()).toEqual(['Aaisha Kent', 'Aahil Ansel', 'Rita Gurung'])
    expect(screen.getByRole('link', { name: /accountsList\.contact\.call/ })).toHaveAttribute('href', 'tel:+977980000')
  })

  it('says how many students owe what, both from the school summary', () => {
    render(<Page />)
    expect(screen.getByText(/accountsFamily\.subtitle:\{"count":14,"amount":"[^"]*2,00,00,000/)).toBeInTheDocument()
  })

  it('pairs no count of its own with the amount when the server sends none', () => {
    h.dashboard = PARITY_SUMMARY()
    render(<Page />)
    expect(screen.queryByText(/accountsFamily\.subtitle/)).toBeNull()
  })

  it('names no owed figure when the summary parts disagree', () => {
    h.dashboard = { ...h.dashboard, outstanding: 1 }
    render(<Page />)
    expect(screen.queryByText(/accountsFamily\.subtitle/)).toBeNull()
  })

  it('All reads every account, most owed first as the server sends it', () => {
    h.search = { chip: 'all' }
    render(<Page />)
    expect(listCalls()).toContainEqual({ sort: 'owed', enrollment: 'active' })
    expect(shown()).toHaveLength(3)
    expect(screen.getAllByText(/57,388\.87/).length).toBeGreaterThan(0)
    expect(screen.getByText(/accountsList\.table\.inclPrevious:\{"amount":"[^"]*9,000/)).toBeInTheDocument()
  })

  it('a link to who owes still works', () => {
    h.search = { chip: 'owes' }
    render(<Page />)
    expect(listCalls()).toContainEqual({ sort: 'owed', hasOutstandingBalance: true, enrollment: 'active' })
  })

  it('a search goes to the server over every account', () => {
    h.search = { q: 'aadesh' }
    render(<Page />)
    expect(listCalls()).toContainEqual({ search: 'aadesh' })
  })

  it('Any status drops the filter on the list and the summary', () => {
    h.search = { status: 'all' }
    render(<Page />)
    expect(listCalls()[0]).toEqual({ sort: 'daysLate', late: true, include: 'payerContact' })
    expect(h.summaryArgs[0]).toEqual(['s', undefined])
  })

  it('names a student status on the row when it is not active', () => {
    ACCOUNTS[2] = { ...ACCOUNTS[2], studentStatus: 'withdrawn' } as unknown as (typeof ACCOUNTS)[number]
    try {
      render(<Page />)
      expect(screen.getByText(/accountsList\.studentStatus\.withdrawn/)).toBeInTheDocument()
    } finally {
      ACCOUNTS[2] = { ...ACCOUNTS[2], studentStatus: undefined } as unknown as (typeof ACCOUNTS)[number]
    }
  })

  it('a grade narrows the loaded rows and says so while more are left to load', () => {
    h.search = { chip: 'all', grade: '3' }
    h.hasMore = true
    render(<Page />)
    expect(shown()).toEqual(['Aahil Ansel'])
    expect(screen.getByText(/accountsList\.phone\.filteredLoadedNoTotal:\{"loaded":3\}/)).toBeInTheDocument()
  })

  it('Export does not wait for pages that can hold nobody that late', () => {
    h.hasMore = true
    h.items = [...ACCOUNTS].sort((a, b) => b.daysLate - a.daysLate).map((a, i) => (i === 2 ? { ...a, daysLate: 5 } : a))
    render(<Page />)
    expect(screen.getByRole('button', { name: 'accountsList.export' })).toBeEnabled()
  })

  it('Export waits until every row is loaded', () => {
    h.hasMore = true
    h.items = ACCOUNTS.filter((x) => x.daysLate >= 60)
    render(<Page />)
    expect(screen.getByRole('button', { name: 'accountsList.export' })).toBeDisabled()
  })

  it("the quick look reads only its child's open invoices, shows the oldest, and opens the account", () => {
    h.search = { sel: 'aahil' }
    render(<Page />)
    expect(h.payablesArgs.every((a) => a[1] === 'aahil')).toBe(true)
    expect(screen.getByRole('link', { name: 'INV-0004' })).toHaveAttribute('href', '/invoices/i1')
    expect(screen.getByRole('button', { name: 'accountsList.quick.pay' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'accountsList.quick.open' }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts/$studentId', params: { studentId: 'aahil' } })
  })

  it('the vice principal reads the list and takes no money', () => {
    h.personas = ['vice-principal']
    h.search = { sel: 'aahil' }
    render(<Page />)
    expect(screen.queryByRole('button', { name: 'accountsList.quick.pay' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'accountsList.pay' })).toBeNull()
  })
})

describe('what the drawing has no pill or count for', () => {
  const wentTo = () => h.navigate.mock.calls.map((c) => (c[0] as { search: (p: Record<string, unknown>) => unknown }).search({}))

  it('gives a principal or admin the promises view on a phone', () => {
    h.phone = true
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'accountsFamily.preset.promised' }))
    expect(wentTo()).toContainEqual(expect.objectContaining({ chip: 'promised' }))
  })

  it('gives a principal or admin the promises view under More', async () => {
    render(<Page />)
    for (const trigger of document.querySelectorAll('[aria-haspopup="menu"]')) {
      await userEvent.click(trigger)
      if (screen.queryByText('accountsFamily.preset.promised')) break
    }
    expect(screen.getByRole('menuitem', { name: 'accountsFamily.preset.promised' })).toBeInTheDocument()
    await userEvent.click(screen.getByText('accountsFamily.preset.promised'))
    expect(wentTo()).toContainEqual(expect.objectContaining({ chip: 'promised' }))
  })

  it.each([
    ['all the late rows are here', false, 'footCounted'],
    ['the amount order stopped at the first page', true, 'foot'],
  ])('counts the students under the list only when %s', (_name, cut, key) => {
    h.search = { order: 'amount' }
    h.items = cut ? Array.from({ length: 50 }, (_, i) => ({ ...ACCOUNTS[1]!, id: `c${i}`, studentId: `c${i}` })) : null
    h.hasMore = cut
    render(<Page />)
    const foot = screen.getByText(new RegExp(`^accountsFamily\\.foot`))
    expect(foot.textContent).toContain(`accountsFamily.${key}`)
    expect(foot.textContent?.includes('footCounted')).toBe(!cut)
  })
})

describe('when nobody is late enough for the opening preset', () => {
  const nobodyThatLate = () => ACCOUNTS.map((a) => ({ ...a, daysLate: 20 }))
  const wentTo = (prev: Record<string, unknown> = {}) => h.navigate.mock.calls.map((c) => (c[0] as { search: (p: Record<string, unknown>) => unknown }).search(prev))

  it('opens on who owes instead', () => {
    h.items = nobodyThatLate()
    render(<Page />)
    expect(wentTo()).toContainEqual({ chip: 'all', show: 'owes' })
    expect(screen.queryByText(/empty\.filtered|No students match/)).toBeNull()
  })

  it('says why on the list of who owes', () => {
    h.items = nobodyThatLate()
    h.search = { chip: 'all', show: 'owes' }
    render(<Page />)
    expect(screen.getByText(/accountsFamily\.noneLate:\{"days":60\}/)).toBeInTheDocument()
    expect(h.navigate).not.toHaveBeenCalled()
  })

  it('leaves a link that names the preset alone', () => {
    h.items = nobodyThatLate()
    h.search = { chip: 'late' }
    render(<Page />)
    expect(h.navigate).not.toHaveBeenCalled()
  })

  it('stays put when nobody owes anything', () => {
    h.items = []
    h.owing = 0
    render(<Page />)
    expect(h.navigate).not.toHaveBeenCalled()
  })

  it('without the contract the first page, most days late first, already answers it', () => {
    h.items = nobodyThatLate()
    h.hasMore = true
    render(<Page />)
    expect(wentTo()).toContainEqual({ chip: 'all', show: 'owes' })
    expect(h.loadMore).not.toHaveBeenCalled()
  })

  it('stays put while later pages of the contract list may hold someone that late', () => {
    h.contract = true
    h.items = nobodyThatLate()
    h.hasMore = true
    render(<Page />)
    expect(h.navigate).not.toHaveBeenCalled()
    expect(h.loadMore).toHaveBeenCalled()
  })

  it('stays on the preset when someone is that late', () => {
    render(<Page />)
    expect(h.navigate).not.toHaveBeenCalled()
  })
})

describe('pages left and nothing found', () => {
  it('says none found yet, not that nobody matches, and offers the next page', () => {
    h.search = { chip: 'all' }
    h.items = []
    h.hasMore = true
    render(<Page />)
    expect(screen.getByText('accountsList.empty.soFar')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'accountsList.empty.loadMore' }))
    expect(h.loadMore).toHaveBeenCalled()
  })
})
