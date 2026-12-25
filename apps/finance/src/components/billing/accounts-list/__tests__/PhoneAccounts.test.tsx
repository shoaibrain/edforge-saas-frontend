/**
 * Accounts on a phone, the counter's front door (#717 spec §5.2): the server
 * searches; with no search, the students who owe; owing is not red.
 *
 * The one data view (#756 §6.5, P4): Grade over the loaded accounts with a
 * live count (Apply while more pages are left to load), chips, a desktop
 * grade link read as a chip, and the filtered-empty state.
 *
 * Board F3 (#765): upright the root screen is titled Accounts, as the dock
 * names it; a balance stays in primary ink, since it is not all overdue,
 * until the server says which part is overdue (edforge#1612): then only
 * that part is in danger ink, and the meta line counts open invoices.
 *
 * Today's "Find a student" arrives with `focus=search`: upright the search
 * field takes focus after the shell's own route focus, and the parameter is
 * dropped from the URL (#777 QA A-8).
 */
import type * as OwedModule from '../../../../../../../packages/finance-services/src/utils/owed'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../../test-utils/phone'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import en from '@edforge/i18n/locales/en/payments.json'
import type * as I18n from '@edforge/i18n'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  filters: [] as unknown[],
  items: [] as unknown[],
  hasMore: false,
  loadMore: vi.fn(),
  dashboard: { outstanding: 425000, totalInvoiced: 900000, totalCollected: 475000, agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 40, amount: 300000 }, { label: '1-30', minDays: 1, maxDays: 30, count: 12, amount: 125000 }] } as Record<string, unknown>,
  dashboardArgs: [] as unknown[][],
  canViewStudents: true,
  isAccountant: false,
}))

vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../../packages/finance-services/src/utils/owed')),
  useStudentAccountsInfinite: (_s: string, filters: unknown) => (h.filters.push(filters), { items: h.items, isLoading: false, error: null, hasMore: h.hasMore, isFetchingNextPage: false, loadMore: h.loadMore, refetch: vi.fn() }),
  useCreateCollectionNote: () => ({ mutateAsync: vi.fn() }),
  useCurrentAcademicYear: () => ({ data: { yearId: 'y', name: '2083' } }),
  useDashboardSummary: (...args: unknown[]) => (h.dashboardArgs.push(args), { data: h.dashboard }),
}))
vi.mock('@edforge/abac', () => ({
  useFinanceFlag: () => false,
  useIsSchoolAccountant: () => h.isAccountant,
  usePermission: (_action: string, resource: string) => resource !== 'students' || h.canViewStudents,
}))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-29' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US' }),
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate }))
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

import { PhoneAccounts } from '../PhoneAccounts'

beforeAll(async () => {
  setPhone()
  const { initI18n } = await vi.importActual<typeof I18n>('@edforge/i18n')
  await initI18n().changeLanguage('en')
})
afterAll(() => resetViewport())

const account = (id: string, name: string, balance: number, gradeLevel?: string) => ({ id, studentId: `stu-${id}`, schoolId: 's-1', studentName: name, balance, totalPaid: 0, lastPaymentDate: null, createdAt: '', updatedAt: '', gradeLevel })

beforeEach(() => {
  h.navigate.mockReset()
  h.filters = []
  h.hasMore = false
  h.loadMore.mockReset()
  h.dashboard = { outstanding: 425000, totalInvoiced: 900000, totalCollected: 475000, agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 40, amount: 300000 }, { label: '1-30', minDays: 1, maxDays: 30, count: 12, amount: 125000 }] }
  h.dashboardArgs = []
  h.canViewStudents = true
  h.isAccountant = false
  h.items = [account('1', 'Asha Thakur', 12500, '5'), account('2', 'Bikash Rai', 0, '2'), account('3', 'Chandra Lama', -500), account('4', 'Dipa Shah', 900, '5')]
})

const navigatedSearch = () => (h.navigate.mock.calls.at(-1)?.[0] as { search: (p: Record<string, unknown>) => Record<string, unknown> }).search({})

describe('the ways in from Accounts', () => {
  it('is one link on Accounts for whoever may see students, and nothing for whoever may not', () => {
    const page = render(<PhoneAccounts schoolId="s-1" search={{} as never} />)
    expect(screen.getByRole('link', { name: 'Students' })).toHaveAttribute('href', '/academics/students')
    page.unmount()
    h.canViewStudents = false
    render(<PhoneAccounts schoolId="s-1" search={{} as never} />)
    expect(screen.queryByRole('link', { name: 'Students' })).toBeNull()
  })

  it('gives an accountant the money pages their phone has no tab for, and nobody else', () => {
    const page = render(<PhoneAccounts schoolId="s-1" search={{} as never} />)
    expect(screen.queryByRole('link', { name: 'Invoices' })).toBeNull()
    page.unmount()
    h.isAccountant = true
    render(<PhoneAccounts schoolId="s-1" search={{} as never} />)
    for (const [name, href] of [['Invoices', '/finance/invoices'], ['Agreements', '/finance/agreements'], ['Discount rules', '/finance/configuration/discount-rules']]) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href)
    }
  })
})

describe('PhoneAccounts', () => {
  it("Today's Find a student lands in the search, after the shell focuses main, and clears the request", async () => {
    // The shell moves focus to main a frame after the route changes.
    const main = document.createElement('main')
    main.tabIndex = -1
    document.body.appendChild(main)
    try {
      render(<PhoneAccounts schoolId="s-1" search={{ focus: 'search' }} />)
      requestAnimationFrame(() => main.focus())
      await waitFor(() => expect(document.activeElement).toBe(screen.getByPlaceholderText('Search accounts')))
      expect(h.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/accounts', replace: true }))
      expect(navigatedSearch()).toEqual({ focus: undefined })
    } finally {
      main.remove()
    }
  })

  it('without the request, the search is left alone', async () => {
    render(<PhoneAccounts schoolId="s-1" search={{}} />)
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0))))
    expect(document.activeElement).not.toBe(screen.getByPlaceholderText('Search accounts'))
    expect(h.navigate).not.toHaveBeenCalled()
  })

  it('opens on the students who owe, with the school total, and no table', () => {
    render(<PhoneAccounts schoolId="s-1" search={{}} />)
    expect(h.filters.at(-1)).toEqual({ hasOutstandingBalance: true, enrollment: 'active' })
    expect(screen.getByPlaceholderText('Search accounts')).toBeTruthy()
    // The owed model (S3-08, L-1): this year's open invoices and the late part, from the year's summary Finance reads.
    expect(screen.getByText('NPR 4.3 lakh owed this year · NPR 1.3 lakh late')).toBeTruthy()
    expect(h.dashboardArgs.at(-1)).toEqual(['s-1', { academicYear: '2083' }, { enabled: true }])
    expect(screen.getByText('NPR 12,500')).toBeTruthy()
    expect(screen.getByText('Paid up')).toBeTruthy()
    expect(screen.getByText('In credit NPR 500')).toBeTruthy()
    expect(document.querySelector('[data-initials="AT"]')?.getAttribute('aria-hidden')).toBe('true')
    expect(document.querySelector('table')).toBeNull()
  })

  it.each([
    ['upright', setPhone],
    ['on its side', setLandscapePhone],
  ])('%s, is the root screen Accounts and keeps a balance in primary ink', (_how, size) => {
    size()
    try {
      render(<PhoneAccounts schoolId="s-1" search={{}} />)
      expect(getPhoneChrome()).toMatchObject({ chrome: 'root', title: 'Accounts' })
      expect(screen.getByText('NPR 12,500').className).not.toMatch(/danger|error/)
    } finally {
      setPhone()
    }
  })

  it('draws only the overdue part in danger ink and counts open invoices when the server sends them (edforge#1612)', () => {
    const withAge = (a: ReturnType<typeof account>, overdueAmount: number, openInvoiceCount: number) => ({ ...a, overdueAmount, openInvoiceCount })
    h.items = [
      withAge(account('1', 'Student Alpha', 12500, '5'), 1800, 2),
      withAge(account('2', 'Student Beta', 9600, '8'), 9600, 1),
      withAge(account('3', 'Student Gamma', 4000, '3'), 0, 1),
      // Previous dues only: no open invoice, nothing overdue.
      withAge(account('4', 'Student Delta', 700), 0, 0),
    ]
    const { unmount } = render(<PhoneAccounts schoolId="s-1" search={{}} />)
    const row = (name: string) => screen.getByText(name).closest('a') as HTMLElement
    // Partly overdue: the balance stays neutral, the overdue part beneath it in danger ink.
    expect(within(row('Student Alpha')).getByText('NPR 12,500').className).not.toMatch(/danger/)
    expect(within(row('Student Alpha')).getByText('NPR 1,800 late').className).toMatch(/danger/)
    expect(within(row('Student Alpha')).getByText('Grade 5 · 2 invoices')).toBeTruthy()
    // All overdue: the balance itself in danger ink, as board F3 draws it, and read out as overdue.
    expect(within(row('Student Beta')).getByText('NPR 9,600').className).toMatch(/danger/)
    expect(row('Student Beta').textContent).toContain('NPR 9,600 late')
    expect(within(row('Student Beta')).getByText('Grade 8 · 1 invoice')).toBeTruthy()
    // Nothing overdue: neutral, as today.
    expect(within(row('Student Gamma')).getByText('NPR 4,000').className).not.toMatch(/danger/)
    expect(row('Student Gamma').textContent).not.toContain(' late')
    expect(row('Student Delta').textContent).not.toMatch(/invoice|late/)
    unmount()

    // On its side a row reads the same.
    setLandscapePhone()
    try {
      render(<PhoneAccounts schoolId="s-1" search={{}} />)
      expect(within(row('Student Beta')).getByText('NPR 9,600').className).toMatch(/danger/)
      expect(within(row('Student Alpha')).getByText('Grade 5 · 2 invoices')).toBeTruthy()
    } finally {
      setPhone()
    }
  })

  it('keeps a row as before when the server sends no overdue part or invoice count', () => {
    h.items = [account('1', 'Student Alpha', 12500, '5')]
    render(<PhoneAccounts schoolId="s-1" search={{}} />)
    const row = screen.getByText('Student Alpha').closest('a') as HTMLElement
    expect(within(row).getByText('NPR 12,500').className).not.toMatch(/danger/)
    expect(within(row).getByText('Grade 5')).toBeTruthy()
    expect(row.textContent).not.toMatch(/invoice|late/)
  })

  it('searches the server from two letters', () => {
    render(<PhoneAccounts schoolId="s-1" search={{ q: 'as' }} />)
    expect(h.filters.at(-1)).toEqual({ search: 'as' })
  })

  it('typing writes the search to the address', async () => {
    render(<PhoneAccounts schoolId="s-1" search={{}} />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'as' } })
    await waitFor(() => expect(navigatedSearch()).toMatchObject({ q: 'as' }))
  })

  it('a row opens the student’s account', () => {
    render(<PhoneAccounts schoolId="s-1" search={{}} />)
    fireEvent.click(screen.getByRole('link', { name: /Asha Thakur/ }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts/$studentId', params: { studentId: 'stu-1' }, search: {} })
  })

  it('a link to everyone shows every account', () => {
    render(<PhoneAccounts schoolId="s-1" search={{ chip: 'all' }} />)
    expect(h.filters.at(-1)).toEqual({ enrollment: 'active' })
  })

  it("Any status (the sheet's, or the desktop's link) drops the enrolled filter (B-5)", () => {
    render(<PhoneAccounts schoolId="s-1" search={{ status: 'all' }} />)
    expect(h.filters.at(-1)).toEqual({ hasOutstandingBalance: true })
  })

  it('filters by Grade over the loaded accounts, counting the rows it then shows', () => {
    render(<PhoneAccounts schoolId="s-1" search={{}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = screen.getByRole('dialog', { name: 'Filters' })
    expect(within(within(sheet).getByRole('group', { name: 'Grade' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual(['Grade 2', 'Grade 5'])
    expect(within(sheet).getByRole('button', { name: 'Show 4 results' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Grade 5' }))
    expect(within(sheet).getByRole('button', { name: 'Show 2 results' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Grade 2' }))
    expect(within(sheet).getByRole('button', { name: 'Show 3 results' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Show 3 results' }))
    expect(navigatedSearch()).toMatchObject({ filters: 'grade:5,2', grade: undefined })
  })

  it('upright, with more to load, counts what is loaded and says so; the list says it filtered the loaded pages (#777 A-9)', () => {
    h.hasMore = true
    render(<PhoneAccounts schoolId="s-1" search={{}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = screen.getByRole('dialog', { name: 'Filters' })
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Grade 5' }))
    expect(within(sheet).getByRole('button', { name: 'Show 2 loaded' })).toBeTruthy()
    expect(within(sheet).queryByRole('button', { name: /results|Apply/ })).toBeNull()
  })

  it('upright, a grade filter over a partial load says so and loads more accounts, not "more" of the grade (#777 A-9)', () => {
    h.hasMore = true
    render(<PhoneAccounts schoolId="s-1" search={{ filters: 'grade:5' }} />)
    expect(screen.getByText('Filtered over the 4 accounts loaded so far. Load more to look further.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Show \d+ more$/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Load 50 more accounts' }))
    expect(h.loadMore).toHaveBeenCalled()
  })

  it('a grade link the loaded pages do not hold yet still shows its chip (#777 A-9)', () => {
    h.hasMore = true
    render(<PhoneAccounts schoolId="s-1" search={{ grade: '9' }} />)
    expect(screen.getByRole('button', { name: 'Remove filter Grade 9' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Load 50 more accounts' })).toBeTruthy()
  })

  it('names no owed figure when the summary parts disagree, and none summed from the pages (S3-08)', () => {
    h.dashboard = { ...h.dashboard, outstanding: 999999 }
    render(<PhoneAccounts schoolId="s-1" search={{}} />)
    expect(screen.queryByText(/owed this year/)).toBeNull()
  })

  it('on its side, counts the loaded accounts while more are left to load, as upright', () => {
    h.hasMore = true
    setLandscapePhone()
    try {
      render(<PhoneAccounts schoolId="s-1" search={{}} />)
      fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
      expect(within(screen.getByRole('dialog', { name: 'Filters' })).getByRole('button', { name: /^Show \d+ loaded$/ })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Show 50 more' })).toBeTruthy()
    } finally {
      setPhone()
    }
  })

  it('reads a desktop grade link as a chip, and says so when a search finds nothing', () => {
    h.items = [account('2', 'Bikash Rai', 400, '2'), account('9', 'Hari Nepal', 300, '3')]
    const { unmount } = render(<PhoneAccounts schoolId="s-1" search={{ grade: '2' }} />)
    expect(screen.getByText('Bikash Rai')).toBeTruthy()
    expect(screen.queryByText('Hari Nepal')).toBeNull()
    expect(screen.getByRole('button', { name: 'Remove filter Grade 2' })).toBeTruthy()
    unmount()
    h.items = []
    render(<PhoneAccounts schoolId="s-1" search={{ q: 'zz' }} />)
    expect(screen.getByText('No accounts match these filters')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(navigatedSearch()).toMatchObject({ q: undefined, filters: undefined, grade: undefined })
  })
})
