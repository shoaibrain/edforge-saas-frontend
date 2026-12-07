/**
 * S1-11: the desktop counter and the phone counter show one owed total for
 * the same payer. A fee billed twice counts once on both (it used to count
 * twice on the phone).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown>) => (o && 'amount' in o ? `${key} ${String(o.amount)}${'count' in o ? ` ${String(o.count)}` : ''}` : key),
    i18n: { language: 'en' },
  }),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useRouter: () => ({ history: { canGoBack: () => false, back: vi.fn() } }),
  Link: ({ children }: { children: unknown }) => children,
}))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ formatWhole: (n: number) => `Rs ${n}` }) }))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => false }))
vi.mock('@edforge/finance-services', () => ({
  useDownloadReceiptPdf: () => ({ mutate: vi.fn() }),
  useSchoolFamilies: () => ({ data: [] }),
  useSearchStudents: () => ({ data: undefined, isLoading: false }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ calendarSystem: 'gregorian', currency: 'NPR' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../bill/WhoField', () => ({ WhoField: () => null }))

const lines = [
  { key: 'i1', studentId: 's1', kind: 'invoice', invoiceId: 'inv-1', fee: 'Tuition, Baisakh', dueDate: '2026-04-20', owed: 1000, daysLate: 0, duplicate: false, partPaid: false },
  { key: 'i2', studentId: 's1', kind: 'invoice', invoiceId: 'inv-2', fee: 'Transport', dueDate: '2026-05-20', owed: 500, daysLate: 0, duplicate: false, partPaid: false },
  { key: 'i3', studentId: 's1', kind: 'invoice', invoiceId: 'inv-3', fee: 'Transport', dueDate: '2026-05-21', owed: 500, daysLate: 0, duplicate: true, partPaid: false },
]
const allocation = { paying: new Map(), applied: 0, change: 0, overpaid: false, toCollect: 0, leftAfter: 0, cleared: 0, partPaid: 0, byChild: new Map() }
const p = {
  payer: { kind: 'student', studentId: 's1', name: 'Aarav Sharma' },
  payerAccount: null,
  familyInfo: null,
  children: [{ studentId: 's1', name: 'Aarav Sharma', grade: '5' }],
  left: new Set<string>(),
  included: new Set(['i1', 'i2']),
  lines,
  allocation,
  plan: { kind: 'none' },
  todayTotals: { received: null, failed: false, truncated: false, retry: vi.fn() },
  result: null,
  loading: false,
  failedToLoad: false,
  busy: false,
  error: null,
  blocked: null,
  amount: 0,
  received: '',
  method: 'cash',
  methods: ['cash'],
  presets: [],
  reference: '',
  notes: '',
  paidDate: '2026-12-06',
  today: '2026-12-06',
  paidToday: null,
  paidTodayOnAccount: null,
  discounts: new Map(),
  discountsDisabled: true,
  tokens: [],
  setTokens: vi.fn(),
  setIncluded: vi.fn(),
  setAmount: vi.fn(),
  setReceived: vi.fn(),
  setMethod: vi.fn(),
  setReference: vi.fn(),
  setNotes: vi.fn(),
  setPaidDate: vi.fn(),
  setDiscount: vi.fn(),
  toggleChild: vi.fn(),
  submit: vi.fn(),
  reset: vi.fn(),
}
vi.mock('../useTakePayment', () => ({ useTakePayment: () => p }))

import { TakePaymentPage } from '../TakePaymentPage'
import { PhoneCounter } from '../PhoneCounter'

afterEach(cleanup)

describe('one owed total on both counters (S1-11)', () => {
  it('the desktop counter says the payer owes Rs 1500, not Rs 2000', () => {
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText(/takePayment\.payer\.owes Rs 1500/)).toBeInTheDocument()
    expect(screen.queryByText(/Rs 2000/)).toBeNull()
  })

  it('the phone counter shows the same Rs 1500', () => {
    render(<PhoneCounter schoolId="sch-1" search={{} as never} />)
    expect(screen.getAllByText('Rs 1500').length).toBeGreaterThan(0)
    expect(screen.queryByText(/Rs 2000/)).toBeNull()
  })
})

describe('one late total on both counters (S3-11, W2-D1)', () => {
  const late = [
    { ...lines[0]!, daysLate: 47 },
    { ...lines[1]!, daysLate: 16 },
    // A repeated fee is late too, but counts once, as in what is owed.
    { ...lines[2]!, daysLate: 15 },
  ]
  afterEach(() => {
    p.lines = lines
  })

  it('the desktop counter shows Rs 1500 late, 47 days at the oldest', () => {
    p.lines = late
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText('takePayment.owed.late Rs 1500 47')).toBeInTheDocument()
  })

  it('the phone counter shows the same Rs 1500 late', () => {
    p.lines = late
    render(<PhoneCounter schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText('takePayment.phone.late Rs 1500 47')).toBeInTheDocument()
  })

  it('the desktop counter warns when the payer\'s account says they paid today', () => {
    p.paidTodayOnAccount = true as never
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    expect(screen.getAllByRole('note').some((n) => n.textContent?.includes('takePayment.money.paidToday'))).toBe(true)
    p.paidTodayOnAccount = null
  })
})

describe('the desktop counter in the page kit (S8-12)', () => {
  it('has the page title as its one h1, with Cancel beside it and no hero card', () => {
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.textContent).toBe('takePayment.title')
    const head = h1.closest('header')!
    expect(head.textContent).toContain('takePayment.cancel')
    expect(head.className).not.toContain('rounded-2xl')
  })

  it("puts today's takings in the title line, not in a card", () => {
    p.todayTotals = { received: { net: 4200, count: 3 }, failed: false, truncated: false, retry: vi.fn() } as never
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    const head = screen.getByRole('heading', { level: 1 }).closest('header')!
    expect(head.textContent).toContain('Rs 4200')
    expect(head.textContent).toContain('takePayment.today.count')
    p.todayTotals = { received: null, failed: false, truncated: false, retry: vi.fn() } as never
  })
})

