/**
 * Student accounts on the shared table (F-4c), one sheet per viewer: the
 * accountant opens on 30+ days late with the guardian's number as the call
 * button; the principal, admin and vice principal on 60+ with the plan
 * column. Ticking families turns the toolbar into "Remind N guardians"; the
 * quick look's filled step is Take payment for the accountant and Remind for
 * the leaders; a phone row carries the student, what is owed and how late.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import Page from '../index'

const acc = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  id: `acc-${id}`,
  studentId: id,
  schoolId: 's',
  studentName: name,
  gradeLevel: '4',
  balance: 15800,
  totalPaid: 0,
  lastPaymentDate: null,
  createdAt: '',
  updatedAt: '',
  daysLate: 45,
  oldestDueDate: '2026-10-07',
  familyId: `fam-${id}`,
  payerContact: { name: `${name} Guardian`, relationship: 'mother', phone: '+977 9851023456', source: 'contact' },
  ...over,
})
const ACCOUNTS = [
  acc('aarav', 'Aarav Sharma', { promise: { id: 'p', amount: 5000, promisedDate: '2026-11-24', state: 'pending' } }),
  acc('bina', 'Bina Gurung', { balance: 7200, daysLate: 33, lastNotice: { sentAt: '2026-11-10T09:00:00Z', channel: 'whatsapp' }, followUp: { priority: 'high', score: 1, reasons: [{ code: 'ON_AGREEMENT', points: 1 }] } }),
  acc('chiran', 'Chiran Thapa', { balance: 5900, daysLate: 31, payerContact: null }),
]
const SUMMARY = {
  totalAccounts: 272,
  accountsWithBalance: 214,
  accountsFullyPaid: 50,
  totalOutstanding: 1224200,
  totalPaid: 0,
  truncated: false,
  accounts: { total: 272, owes: 214, late: 38, previousDues: 0, onAgreement: 12, nothingOwed: 50, neverBilled: 0, owesNeverPaid: 0, over60: 17 },
  byGrade: [{ gradeLevel: '4', owed: 1, late: 1 }, { gradeLevel: '10', owed: 1, late: 1 }],
}

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  search: {} as Record<string, unknown>,
  lead: false,
  contract: true,
  more: false,
  listArgs: [] as unknown[][],
  summary: null as unknown,
  notes: vi.fn(),
  print: vi.fn(),
}))

vi.mock('@edforge/abac', async (original) => ({
  ...(await original<object>()),
  useIsSchoolLead: () => h.lead,
  useFinanceFlag: () => h.contract,
}))
vi.mock('@edforge/finance-services', () => ({
  useCreateCollectionNote: () => ({ mutateAsync: h.notes }),
  useDownloadStatementPdf: () => ({ mutateAsync: h.print }),
  useStudentAccountsInfinite: (...args: unknown[]) => {
    h.listArgs.push(args)
    const filters = args[1] as { familyId?: string }
    return { items: filters?.familyId ? [] : ACCOUNTS, isLoading: false, error: null, hasMore: h.more, loadMore: vi.fn(), isFetchingNextPage: false, refetch: vi.fn() }
  },
  useStudentAccountSummary: () => ({ data: h.summary }),
  useStudentFamily: (_s: string, id: string) => ({ data: { family: { id: 'f', name: 'Sharma' }, siblings: [{ studentId: id }, { studentId: 'aditi', studentName: 'Aditi Sharma', gradeLevel: '2' }] } }),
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
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

beforeEach(() => {
  h.navigate.mockReset()
  h.notes.mockReset()
  h.print.mockReset()
  h.search = {}
  h.lead = false
  h.contract = true
  h.more = false
  h.listArgs = []
  h.summary = SUMMARY
  setDesktop()
})
afterEach(() => {
  cleanup()
  resetViewport()
})

const heads = () => screen.getAllByRole('columnheader').map((c) => c.textContent ?? '').filter(Boolean)
const presets = () => within(screen.getAllByRole('group').find((g) => within(g).queryAllByRole('button', { pressed: true }).length > 0)!).getAllByRole('button')
const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement
const listRead = () => h.listArgs.map((a) => a[1] as Record<string, unknown>).find((p) => !p.familyId)

describe('Student accounts, the accountant', () => {
  it('opens on 30+ days late, ranked most days late first, with who to call', () => {
    render(<Page />)
    expect(listRead()).toEqual({ enrollment: 'active', include: 'payerContact', late: true, minDaysLate: 31, sort: 'daysLate' })
    expect(heads()).toEqual(['accountsTable.col.student', 'accountsTable.col.guardian', 'accountsTable.col.owes', 'accountsTable.col.late', 'accountsTable.col.lastContact'])
    // The summary has no 30+ count: the chip counts the 30+ list, read to its end.
    expect(presets().map((b) => b.textContent)).toEqual(['accountsTable.presets.late303', 'accountsTable.presets.promised', 'accountsTable.presets.plan12', 'accountsTable.presets.owes214', 'accountsTable.presets.everyone272'])
    expect(presets()[0]).toHaveAttribute('aria-pressed', 'true')
  })

  it('gives 30+ days late no count while more of its pages are unread', () => {
    h.more = true
    render(<Page />)
    expect(presets()[0]!.textContent).toBe('accountsTable.presets.late30')
  })

  it('?view=cards draws a card per family with what is owed and how late, and the toggle writes the address', () => {
    h.search = { view: 'cards' }
    render(<Page />)
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    const card = screen.getByText('Aarav Sharma').closest('li, article, div[role=button], button') as HTMLElement
    expect(card).toHaveTextContent('15,800')
    const toggle = screen.getAllByRole('radio')
    expect(toggle.find((r) => r.getAttribute('aria-checked') === 'true')).toBeDefined()
    fireEvent.click(toggle.find((r) => r.getAttribute('aria-checked') !== 'true')!)
    expect(h.navigate).toHaveBeenCalled()
  })

  it("the guardian's number is the call button, and there is no other row action", () => {
    render(<Page />)
    const call = within(rowOf('Aarav Sharma')).getByRole('link', { name: /accountsTable\.call:\{"name":"Aarav Sharma Guardian"\}/ })
    expect(call).toHaveAttribute('href', 'tel:+9779851023456')
    expect(within(rowOf('Chiran Thapa')).getByText('accountsTable.noGuardian')).toBeInTheDocument()
    expect(within(rowOf('Aarav Sharma')).queryAllByRole('button')).toHaveLength(0)
  })

  it('days late is a word in its tone, never a chip; the last contact shows a promise by its date', () => {
    render(<Page />)
    const late = within(rowOf('Aarav Sharma')).getByText(/words\.daysLate:\{"count":45\}/)
    expect(late).toHaveAttribute('data-tone', 'danger')
    expect(late.className).not.toMatch(/rounded/)
    expect(within(rowOf('Aarav Sharma')).getByText(/accountsTable\.contact\.promised:\{"date":"November 24"\}/)).toBeInTheDocument()
    expect(within(rowOf('Bina Gurung')).getByText(/accountsTable\.contact\.messaged:\{"date":"November 10"\}/)).toBeInTheDocument()
  })

  it('ticking families turns the toolbar into Remind N guardians (filled) and Print statements', () => {
    render(<Page />)
    fireEvent.click(within(rowOf('Aarav Sharma')).getByRole('checkbox'))
    fireEvent.click(within(rowOf('Bina Gurung')).getByRole('checkbox'))
    const remind = screen.getByRole('button', { name: /accountsTable\.bulk\.remind:\{"count":2/ })
    expect(screen.getByRole('button', { name: 'accountsTable.bulk.print' })).toBeInTheDocument()
    expect(screen.getByText(/accountsTable\.bulk\.owed/)).toHaveTextContent('23,000')
    fireEvent.click(remind)
    expect(screen.getByRole('dialog')).toHaveTextContent(/Aarav Sharma/)
  })

  it('the quick look holds the family, and Take payment is the filled step', () => {
    h.search = { sel: 'aarav' }
    render(<Page />)
    const ql = screen.getByRole('complementary')
    expect(within(ql).getByText('Aditi Sharma')).toBeInTheDocument()
    expect(within(ql).getByRole('button', { name: /accountsTable\.quick\.pay/ })).toBeInTheDocument()
    expect(within(ql).getByRole('button', { name: /accountsTable\.quick\.promise/ })).toBeInTheDocument()
    expect(within(ql).queryByRole('button', { name: /accountsTable\.quick\.remind/ })).not.toBeInTheDocument()
    expect(heads()).not.toContain('accountsTable.col.guardian')
  })

  it('Promised this week keeps the promises that fall this week among the loaded pages, and says so', () => {
    h.search = { show: 'promised' }
    render(<Page />)
    expect(listRead()).toMatchObject({ hasOutstandingBalance: true, sort: 'followUp' })
    expect(screen.getByText('Aarav Sharma')).toBeInTheDocument()
    expect(screen.queryByText('Bina Gurung')).not.toBeInTheDocument()
    expect(screen.getByText(/accountsTable\.foot\.promised/)).toBeInTheDocument()
  })

  it('without the 1768 contract: the ranked read, and no On a plan preset', () => {
    h.contract = false
    render(<Page />)
    expect(listRead()).toEqual({ enrollment: 'active', include: 'payerContact', sort: 'daysLate', minDaysLate: 31 })
    expect(presets().map((b) => b.textContent)).not.toContain('accountsTable.presets.plan12')
  })
})

describe('Student accounts, the principal, admin and vice principal', () => {
  beforeEach(() => {
    h.lead = true
  })

  it('opens on 60+ days late with the plan column instead of the phone', () => {
    render(<Page />)
    expect(listRead()).toEqual({ enrollment: 'active', include: 'payerContact', over60: true, sort: 'daysLate' })
    expect(heads()).toEqual(['accountsTable.col.student', 'accountsTable.col.owes', 'accountsTable.col.late', 'accountsTable.col.plan'])
    expect(presets().map((b) => b.textContent)).toEqual(['accountsTable.presets.late6017', 'accountsTable.presets.owes214', 'accountsTable.presets.everyone272'])
    expect(within(rowOf('Bina Gurung')).getByText('accountsTable.plan.on')).toBeInTheDocument()
    expect(within(rowOf('Aarav Sharma')).getByText('accountsTable.plan.none')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /accountsTable\.call/ })).not.toBeInTheDocument()
  })

  it('bulk is Remind N guardians alone', () => {
    render(<Page />)
    fireEvent.click(within(rowOf('Aarav Sharma')).getByRole('checkbox'))
    expect(screen.getByRole('button', { name: /accountsTable\.bulk\.remind:\{"count":1/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'accountsTable.bulk.print' })).not.toBeInTheDocument()
  })

  it("the quick look's filled step is Remind the guardian", () => {
    h.search = { sel: 'aarav' }
    render(<Page />)
    const ql = screen.getByRole('complementary')
    fireEvent.click(within(ql).getByRole('button', { name: /accountsTable\.quick\.remind:\{"name":"Aarav Sharma Guardian"\}/ }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(within(ql).queryByRole('button', { name: /accountsTable\.quick\.pay/ })).not.toBeInTheDocument()
  })
})

describe('Student accounts on a phone', () => {
  it('a row carries the student, what is owed and how late, and opens the account', () => {
    setPhone()
    render(<Page />)
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    const row = screen.getByText('Aarav Sharma').closest('button') as HTMLElement
    expect(row).toHaveTextContent('15,800')
    expect(row).toHaveTextContent(/words\.daysLate/)
    expect(row).not.toHaveTextContent('Guardian')
    fireEvent.click(row)
    expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts/$studentId', params: { studentId: 'aarav' } })
  })
})

describe('Student accounts, paid up', () => {
  it('says every family is paid up, and offers every account', () => {
    h.summary = { ...SUMMARY, accountsWithBalance: 0, accounts: { ...SUMMARY.accounts, owes: 0 } }
    render(<Page />)
    expect(screen.getAllByText('accountsTable.paid.title').length).toBeGreaterThan(0)
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /accountsTable\.paid\.seeAll/ })).toBeInTheDocument()
  })
})
