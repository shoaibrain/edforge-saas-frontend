/**
 * The counter as the approved review draws it (F-5), on both counters: one
 * owed and one late total for the same payer (S1-11, S3-11), the workspace
 * before anyone is picked (expected today, who owes, the drawer), the
 * brother's or sister's bill offered unticked, the ten-minute warning, and
 * Done's Print, Share and Next payment.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'
import { createContext } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'

const download = vi.fn()
const share = vi.fn()
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown>) => [key, ...['amount', 'count', 'name', 'receipt'].filter((f) => o && f in o).map((f) => String(o![f]))].join(' '),
    i18n: { language: 'en' },
  }),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useRouter: () => ({ history: { canGoBack: () => false, back: vi.fn() } }),
  Link: ({ children }: { children: unknown }) => children,
}))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ formatWhole: (n: number) => `Rs ${n}` }) }))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => false, useFinanceFlag: () => false, ABACContext: createContext({ user: { id: 'u-1', name: 'Kishor KC' } }) }))
vi.mock('@edforge/finance-services', () => ({
  useDownloadReceiptPdf: () => ({ mutate: download }),
  useFamilySearch: () => ({ data: undefined, isFetching: false }),
  useFamily: () => ({ data: undefined }),
  useSearchStudents: () => ({ data: undefined, isLoading: false }),
  useCloseDrawer: () => ({ isPending: false, mutateAsync: vi.fn() }),
}))
vi.mock('../../../../lib/share-receipt', () => ({ useShareReceipt: () => ({ mutate: share }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ calendarSystem: 'gregorian', currency: 'NPR', locale: 'en-US', timeFormat: '12h', timezone: 'UTC' }),
  useSchoolCurrency: () => 'NPR',
}))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolTimeZone: () => 'UTC' }))
vi.mock('../../bill/WhoField', () => ({ WhoField: () => null }))

const desk = {
  accountant: true,
  accountsLoading: false,
  accountsFailed: false,
  retryAccounts: vi.fn(),
  expected: [{ studentId: 's9', name: 'Sneha Rai', guardian: 'Mina Rai', why: { kind: 'plan', part: 2, of: 4 }, amount: 3950 }],
  owing: [{ studentId: 's8', name: 'Bishal Thapa', grade: '5', guardian: 'Ram Thapa', phone: '9800000001', owed: 15800, daysLate: 45 }],
  drawer: { total: 128400, count: 14, methods: [{ gateway: 'cash', count: 9, amount: 61800 }, { gateway: 'esewa', count: 2, amount: 31200 }], cash: 61800, since: '2026-12-06T03:25:00.000Z', last: { id: 'pay-1188', receiptNumber: 'R-1188', studentName: 'Aarav Sharma', createdAt: '2026-12-06T03:56:00.000Z' }, rows: [] },
  drawerLoading: false,
  drawerKnown: true,
  drawerFailed: false,
  drawerShort: false,
  taken: [],
  accountsShort: 0,
}
vi.mock('../useCounterDesk', () => ({ useCounterDesk: () => desk }))

const lines = [
  { key: 'i1', studentId: 's1', kind: 'invoice', invoiceId: 'inv-1', invoiceNumber: 'INV-1', fee: 'Tuition, Baisakh', dueDate: '2026-04-20', owed: 1000, daysLate: 0, duplicate: false, partPaid: false },
  { key: 'i2', studentId: 's1', kind: 'invoice', invoiceId: 'inv-2', invoiceNumber: 'INV-2', fee: 'Transport', dueDate: '2026-05-20', owed: 500, daysLate: 0, duplicate: false, partPaid: false },
  { key: 'i3', studentId: 's1', kind: 'invoice', invoiceId: 'inv-3', invoiceNumber: 'INV-3', fee: 'Transport', dueDate: '2026-05-21', owed: 500, daysLate: 0, duplicate: true, partPaid: false },
]
const allocation = { paying: new Map([['i1', 1000], ['i2', 500]]), applied: 1500, change: 0, overpaid: false, toCollect: 1500, leftAfter: 0, cleared: 2, partPaid: 0, byChild: new Map() }
const base = () => ({
  payer: { kind: 'student', studentId: 's1', name: 'Aarav Sharma' } as unknown,
  payerAccount: null,
  familyInfo: null,
  children: [{ studentId: 's1', name: 'Aarav Sharma', grade: '5', invoices: [], openingBalance: 0 }],
  left: new Set<string>(),
  included: new Set(['i1', 'i2']),
  lines,
  allocation,
  plan: { kind: 'one', children: 1, invoices: 2 },
  result: null as unknown,
  loading: false,
  failedToLoad: false,
  busy: false,
  online: true,
  error: null as string | null,
  blocked: null as string | null,
  amount: 1500,
  received: '',
  method: 'cash',
  methods: ['cash', 'bank_transfer', 'cheque'],
  presets: [],
  reference: '',
  notes: '',
  paidDate: '2026-12-06',
  today: '2026-12-06',
  paidTodayOnAccount: null as unknown,
  discounts: new Map(),
  discountsDisabled: true,
  siblingBills: [{ invoiceId: 'inv-9', invoiceNumber: 'INV-9', studentId: 's2', studentName: 'Aditi Sharma', gradeLevel: '3', status: 'issued', amountDue: 2200, dueDate: '2026-12-31', currency: 'NPR' }],
  siblingPicks: new Set<string>(),
  toggleSibling: vi.fn(),
  guardian: { name: 'Sita Sharma', phone: '9800000000' } as { name: string; phone?: string } | null,
  duplicate: null as unknown,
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
  submit: vi.fn(async () => undefined),
  reset: vi.fn(),
})
let p = base()
vi.mock('../useTakePayment', () => ({ useTakePayment: () => p }))

import { TakePaymentPage } from '../TakePaymentPage'
import { PhoneCounter } from '../PhoneCounter'

beforeEach(() => {
  p = base()
  download.mockReset()
  share.mockReset()
})
afterEach(cleanup)

describe('one owed total on both counters (S1-11)', () => {
  it('the wide counter counts the payer as owing Rs 1500, not Rs 2000: paying Rs 1000 leaves Rs 500', () => {
    p.amount = 1000
    p.allocation = { ...allocation, paying: new Map([['i1', 1000]]), applied: 1000, leftAfter: 500 }
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText('takePayment.desk.owed Rs 500')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'takePayment.counter.paper.label' })).toHaveTextContent('takePayment.counter.paper.balance Rs 500')
    expect(screen.queryByText(/Rs 2000/)).toBeNull()
  })

  it('the phone counter shows the same Rs 1500', () => {
    render(<PhoneCounter schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText('takePayment.counter.owes Rs 1500')).toBeInTheDocument()
    expect(screen.queryByText(/Rs 2000/)).toBeNull()
  })
})

describe('one late total on both counters (S3-11, W2-D1)', () => {
  const late = () => [{ ...lines[0]!, daysLate: 47 }, { ...lines[1]!, daysLate: 16 }, { ...lines[2]!, daysLate: 15 }]

  it('the wide counter says how late each bill is, as the approved bills step does', () => {
    p.lines = late()
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText('words.daysLate 47')).toBeInTheDocument()
    expect(screen.getByText('words.daysLate 16')).toBeInTheDocument()
  })

  it('the phone counter shows the same Rs 1500 late', () => {
    p.lines = late()
    render(<PhoneCounter schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText(/takePayment\.phone\.late Rs 1500 47/)).toBeInTheDocument()
  })

  it("the wide counter notes when the payer's account says they paid today", () => {
    p.paidTodayOnAccount = true
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    expect(screen.getAllByRole('note').some((n) => n.textContent?.includes('takePayment.money.paidToday'))).toBe(true)
  })
})

describe('the workspace before anyone is picked', () => {
  beforeEach(() => {
    p.payer = undefined
  })

  it('asks who is paying (‹ Payments above the title, no Cancel, as approved), the people expected today and who owes money', () => {
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.textContent).toBe('takePayment.counter.who')
    expect(screen.queryByRole('button', { name: 'takePayment.cancel' })).toBeNull()
    expect(h1.closest('header')!.textContent).toContain('takePayment.counter.back')
    expect(screen.getByText('Sneha Rai')).toBeInTheDocument()
    expect(screen.getByText(/Mina Rai · takePayment\.counter\.why\.plan/)).toBeInTheDocument()
    expect(screen.getByText('Bishal Thapa')).toBeInTheDocument()
    expect(screen.getByText(/Ram Thapa · 9800000001/)).toBeInTheDocument()
  })

  it("draws the cashier's drawer: total, each way of paying with its count, cash to count, last receipt, Close my drawer", () => {
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    const drawer = screen.getByRole('region', { name: /takePayment\.counter\.drawer\.mine/ })
    expect(drawer).toHaveTextContent('Rs 128400')
    expect(drawer).toHaveTextContent('takePayment.counter.drawer.receipts 14')
    expect(drawer).toHaveTextContent('words.method.cash961800')
    expect(within(drawer).getByRole('img', { name: 'takePayment.counter.drawer.mix' }).children).toHaveLength(2)
    expect(drawer).toHaveTextContent('takePayment.counter.drawer.expected Rs 3950 1')
    expect(drawer).toHaveTextContent('takePayment.counter.drawer.cash Rs 61800')
    expect(drawer).toHaveTextContent('R-1188')
    fireEvent.click(within(drawer).getByRole('button', { name: 'takePayment.counter.drawer.printAgain' }))
    expect(download).toHaveBeenCalledWith({ schoolId: 'sch-1', paymentId: 'pay-1188', receiptNumber: 'R-1188' })
    expect(within(drawer).getByRole('button', { name: /takePayment\.counter\.drawer\.close/ })).toBeInTheDocument()
  })

  it('picking someone expected today opens their payment', () => {
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    fireEvent.click(screen.getByText('Sneha Rai'))
    expect(p.setTokens).toHaveBeenCalledWith([{ kind: 'student', studentId: 's9', name: 'Sneha Rai', grade: undefined }])
  })

  it('says when expected today was read from only the first accounts that owe', () => {
    const before = { expected: desk.expected, accountsShort: desk.accountsShort }
    onTestFinished(() => {
      Object.assign(desk, before)
    })
    desk.accountsShort = 1000
    const { unmount } = render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText('takePayment.counter.expectedShort 1000')).toBeInTheDocument()
    unmount()
    desk.expected = []
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText('takePayment.counter.expectedNoneShort 1000')).toBeInTheDocument()
    expect(screen.queryByText('takePayment.counter.expectedNone')).toBeNull()
  })

  it('the phone asks who is paying and lists the same people, with no drawer', () => {
    render(<PhoneCounter schoolId="sch-1" search={{} as never} />)
    expect(screen.getByRole('heading', { level: 1, name: 'takePayment.counter.who' })).toBeInTheDocument()
    expect(screen.getByText('Sneha Rai')).toBeInTheDocument()
    expect(screen.queryByText(/takePayment\.counter\.drawer\./)).toBeNull()
  })
})

describe('the pay step', () => {
  it("offers the brother's or sister's bill unticked under the payer's own", () => {
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText('takePayment.counter.also')).toBeInTheDocument()
    const sibling = screen.getByRole('checkbox', { name: 'takePayment.counter.addSibling Aditi' })
    expect(sibling).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Tuition, Baisakh' })).toBeChecked()
    fireEvent.click(sibling)
    expect(p.toggleSibling).toHaveBeenCalledWith('inv-9')
  })

  it('the receipt fills in beside the form, and Take names the money', () => {
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    const paper = screen.getByRole('group', { name: 'takePayment.counter.paper.label' })
    expect(paper).toHaveTextContent('Sita Sharma')
    expect(paper).toHaveTextContent('Tuition, BaisakhRs 1000')
    expect(paper).toHaveTextContent('takePayment.counter.paper.totalRs 1500')
    fireEvent.click(screen.getByRole('button', { name: 'takePayment.counter.take Rs 1500' }))
    expect(p.submit).toHaveBeenCalledTimes(1)
  })

  it('until it can be taken, the button says what is missing and is described by it (R9)', () => {
    p.blocked = 'Tick a bill'
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    const button = screen.getByRole('button', { name: 'Tick a bill' })
    expect(button).toHaveAccessibleDescription('Tick a bill')
    fireEvent.click(button)
    expect(p.submit).not.toHaveBeenCalled()
  })

  it('warns about a payment in the last ten minutes, and Take becomes Take it again', () => {
    p.duplicate = { payment: { id: 'pay-1188', amount: 6300, receiptNumber: 'R-1188', createdAt: '2026-12-06T03:56:00.000Z' }, minutes: 4 }
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('takePayment.counter.duplicate.title 4')
    expect(alert).toHaveTextContent('takePayment.counter.duplicate.body Rs 6300 Sita Sharma R-1188')
    expect(screen.getByRole('button', { name: 'takePayment.counter.takeAgain Rs 1500' })).toBeInTheDocument()
  })
})

describe('the payment step on a computer or iPad', () => {
  it('says what the payment will do to the account, the drawer and the receipt before Take', () => {
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText('takePayment.desk.account Aarav')).toBeInTheDocument()
    expect(screen.getByText('takePayment.desk.paidUp')).toBeInTheDocument()
    expect(screen.getByText('takePayment.desk.drawerMine').nextElementSibling).toHaveTextContent('Rs 128400 → Rs 129900')
    expect(screen.getByText('takePayment.desk.toApp Sita')).toBeInTheDocument()
  })

  it('asks for the cash handed over and says what to give back', () => {
    const { rerender } = render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    const given = screen.getByLabelText('takePayment.desk.cashGiven')
    expect(given).toHaveValue('1500')
    expect(screen.getByText('takePayment.desk.exact')).toBeInTheDocument()
    fireEvent.change(given, { target: { value: '2,000' } })
    rerender(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText(/takePayment\.desk\.giveBack/).closest('p')).toHaveTextContent('Rs 500')
    fireEvent.change(given, { target: { value: '1200' } })
    expect(screen.getByText('takePayment.desk.short Rs 300')).toBeInTheDocument()
    const take = screen.getByRole('button', { name: 'takePayment.desk.blockedShort' })
    fireEvent.click(take)
    expect(p.submit).not.toHaveBeenCalled()
  })

  it('asks a wallet, QR or bank payment for its reference and prints it on the receipt', () => {
    p.method = 'esewa'
    p.methods = ['cash', 'bank_transfer', 'cheque', 'esewa', 'khalti', 'fonepay', 'connectips']
    p.reference = 'ES-77421'
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    const radios = screen.getAllByRole('radio').map((r) => r.textContent)
    expect(radios).toHaveLength(6)
    expect(radios.slice(0, 2)).toEqual([expect.stringMatching(/cash/), 'takePayment.desk.method.fonepay'])
    expect(radios[4]).toBe('takePayment.desk.method.bank_transfer')
    const ref = screen.getByLabelText('takePayment.desk.reference.esewa')
    expect(ref).toHaveValue('ES-77421')
    expect(screen.queryByLabelText('takePayment.desk.cashGiven')).toBeNull()
    fireEvent.change(ref, { target: { value: 'ES-1' } })
    expect(p.setReference).toHaveBeenCalledWith('ES-1')
    expect(screen.getByRole('group', { name: 'takePayment.counter.paper.label' })).toHaveTextContent('ES-77421')
  })

  it('a refusal says why by its code and that nothing was recorded, with Try again', () => {
    p.error = 'The bill was paid by someone else'
    render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('The bill was paid by someone else')
    expect(alert).toHaveTextContent('takePayment.desk.nothingRecorded')
    fireEvent.click(within(alert).getByRole('button', { name: 'takePayment.desk.tryAgain' }))
    expect(p.submit).toHaveBeenCalledTimes(1)
  })
})

describe('Done offers Print, Share and Next payment', () => {
  const done = () => {
    p.result = { recorded: [{ id: 'pay-1189', amount: 1500, receiptNumber: 'R-1189', gateway: 'cash', status: 'completed', metadata: {}, refunds: [] }] }
  }

  it('on the wide counter', async () => {
    const { rerender } = render(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    fireEvent.click(screen.getByRole('button', { name: 'takePayment.counter.take Rs 1500' }))
    done()
    rerender(<TakePaymentPage schoolId="sch-1" search={{} as never} />)
    expect(screen.getByText('Rs 1500', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByText(/takePayment\.desk\.received/)).toHaveTextContent('Sita Sharma')
    expect(screen.getByRole('group', { name: 'takePayment.counter.paper.label' })).toHaveTextContent('R-1189')
    const changed = screen.getByRole('region', { name: 'takePayment.desk.changed' })
    expect(changed).toHaveTextContent('takePayment.desk.account AaravtakePayment.desk.paidUp')
    expect(changed).toHaveTextContent('takePayment.desk.drawerMineRs 128400 → Rs 129900')
    expect(changed).toHaveTextContent('takePayment.desk.inbox Sita')
    fireEvent.click(screen.getByRole('button', { name: 'takePayment.counter.done.print' }))
    expect(download).toHaveBeenCalledWith({ schoolId: 'sch-1', paymentId: 'pay-1189', receiptNumber: 'R-1189' })
    fireEvent.click(screen.getByRole('button', { name: 'takePayment.counter.done.share' }))
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ paymentId: 'pay-1189', schoolId: 'sch-1', receiptNumber: 'R-1189' }), expect.anything())
    fireEvent.click(screen.getByRole('button', { name: 'takePayment.counter.done.next' }))
    expect(p.reset).toHaveBeenCalled()
  })

  it('on the phone, with the receipt as the guardian gets it', () => {
    setPhone()
    onTestFinished(resetViewport)
    const { rerender } = render(<PhoneCounter schoolId="sch-1" search={{} as never} />)
    fireEvent.click(screen.getByRole('button', { name: 'takePayment.counter.take Rs 1500' }))
    done()
    rerender(<PhoneCounter schoolId="sch-1" search={{} as never} />)
    expect(screen.getByRole('group', { name: 'takePayment.counter.paper.label' })).toHaveTextContent('R-1189')
    fireEvent.click(screen.getByRole('button', { name: 'takePayment.counter.done.print' }))
    expect(download).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'takePayment.counter.done.next' }))
    expect(p.reset).toHaveBeenCalled()
  })
})
