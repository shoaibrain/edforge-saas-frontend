/**
 * #501 (frontend half) — the idempotency key must be minted per FORM
 * SUBMISSION, not per ATTEMPT.
 *
 * The server-side guard only dedupes when the retry carries the SAME key.
 * The drawer used to call `crypto.randomUUID()` inside submit(), so the retry
 * a cashier makes after a network timeout — the one case idempotency exists
 * for — arrived with a different key and booked a second payment however
 * correct the server was. `recordPayment.isPending` only blocks the
 * double-click, which is a different failure.
 *
 * Both halves matter and the pair is the contract:
 *   1. stable across retries within one drawer-open, and
 *   2. regenerated on the next drawer-open,
 * because (1) alone also passes on a hardcoded constant, which would make
 * every subsequent payment on that invoice a silent no-op.
 *
 * FIN-3.5 review: a request whose answer was lost may have been recorded.
 * The drawer re-reads the invoice, shows a payment it finds as recorded,
 * and otherwise lets only the SAME request go again unless the cashier
 * confirms a change. The figures it shows come from the server.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Invoice, Payment, RecordManualPaymentDto } from '@edforge/types'
import { toast } from 'sonner'

const recordedDtos: RecordManualPaymentDto[] = []
/** Queue of outcomes for successive mutateAsync calls; defaults to success. */
type Outcome = 'ok' | 'fail' | { pay: Partial<Payment> & { invoiceAmountDue?: number } } | { err: unknown }
let outcomes: Outcome[] = []
let onCall: (() => void) | null = null

const payment = {
  id: 'pay-1',
  receiptNumber: 'RCP-0001',
} as Payment

const mutateAsync = vi.fn(async (dto: RecordManualPaymentDto): Promise<Payment> => {
  recordedDtos.push(dto)
  onCall?.()
  const outcome = outcomes[recordedDtos.length - 1]
  if (outcome === 'fail') throw new Error('timeout of 30000ms exceeded')
  if (outcome && typeof outcome === 'object' && 'err' in outcome) throw outcome.err
  if (outcome && typeof outcome === 'object' && 'pay' in outcome) return { ...payment, ...outcome.pay } as Payment
  return payment
})

/** What a re-read of the invoice returns, in order; the last one repeats. */
type Reread = { invoice: Partial<Invoice>; payments: Partial<Payment>[] } | 'error'
let rereads: Reread[] = []
const rereadInvoice = vi.fn(async () => {
  const next = rereads.length > 1 ? rereads.shift()! : rereads[0]
  if (!next || next === 'error') throw new Error('network')
  return next
})
let knownPayments: Partial<Payment>[] = []

const apiError = (code: string, message: string) =>
  Object.assign(new Error(message), { response: { status: 409, data: { code, message } } })

vi.mock('@edforge/finance-services', () => ({
  useFinanceSwitches: () => ({ data: undefined }),
  useRecordManualPayment: () => ({ mutateAsync, isPending: false }),
  useRereadInvoice: () => rereadInvoice,
  useInvoicePayments: () => ({ data: knownPayments }),
}))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

// Values are kept in the rendered text, so the figures a message carries can be asserted.
vi.mock('@edforge/i18n', () => ({
  i18n: { language: 'en' },
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown>) => (o ? `${key}${JSON.stringify(o)}` : key),
    i18n: { language: 'en' },
  }),
}))

vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ format: (n: number) => String(n), formatCompact: (n: number) => String(n) }),
}))

let timezone: string | undefined
let calendar: { calendarSystem: string; enableDualDateDisplay: boolean; dateFormat?: string } = {
  calendarSystem: 'gregorian',
  enableDualDateDisplay: false,
}
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({
    currency: 'NPR',
    ...calendar,
    timezone,
  }),
}))

vi.mock('../../../../hooks/useCurrentUserName', () => ({
  useCurrentUserName: () => null,
}))

import { RecordPaymentDrawer } from '../RecordPaymentDrawer'
import { holdPayment } from '../../../../lib/held-payment'

let invoice = {
  id: 'inv-1',
  invoiceNumber: 'INV-0001',
  studentName: 'Test Student',
  currency: 'NPR',
  amountDue: 5000,
} as Invoice

function renderDrawer() {
  const view = render(
    <RecordPaymentDrawer open onClose={vi.fn()} invoice={invoice} schoolId="school-1" />
  )
  const setOpen = (open: boolean) =>
    view.rerender(
      <RecordPaymentDrawer
        open={open}
        onClose={vi.fn()}
        invoice={invoice}
        schoolId="school-1"
      />
    )
  return { setOpen }
}

const button = (pattern: RegExp) =>
  screen.getAllByRole('button').find((b) => pattern.test(b.textContent ?? '')) as HTMLButtonElement | undefined

const recordButton = () => button(/^recordPayment\.drawer\.(recordAmount|recordAgain|checking)/)

async function press(target: HTMLButtonElement | undefined) {
  if (!target) throw new Error('button not found')
  await act(async () => {
    fireEvent.click(target)
  })
}

async function submit() {
  await press(recordButton())
}

const keys = () => recordedDtos.map((dto) => dto.idempotencyKey)

function resetAll() {
  cleanup()
  sessionStorage.clear()
  invoice = { ...invoice, id: 'inv-1', amountDue: 5000 }
  calendar = { calendarSystem: 'gregorian', enableDualDateDisplay: false }
  recordedDtos.length = 0
  outcomes = []
  onCall = null
  rereads = [{ invoice: { amountDue: invoice.amountDue }, payments: [] }]
  knownPayments = []
  timezone = undefined
  mutateAsync.mockClear()
  rereadInvoice.mockClear()
  vi.mocked(toast.success).mockClear()
}

describe('RecordPaymentDrawer idempotency key (#501)', () => {
  beforeEach(resetAll)

  it('reuses one key when the operator retries a failed submit in the same drawer-open', async () => {
    outcomes = ['fail', 'ok']
    renderDrawer()

    await submit()
    await submit()

    expect(recordedDtos).toHaveLength(2)
    expect(keys()[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
    expect(keys()[1]).toBe(keys()[0])
  })

  it('mints a fresh key on the next drawer-open so the second payment is not swallowed', async () => {
    const { setOpen } = renderDrawer()

    await submit()

    setOpen(false)
    setOpen(true)

    await submit()

    expect(recordedDtos).toHaveLength(2)
    expect(keys()[1]).toBeTruthy()
    expect(keys()[1]).not.toBe(keys()[0])
  })
})

describe('RecordPaymentDrawer amount field (FIN-2.0)', () => {
  beforeEach(resetAll)

  it('keeps only a valid amount: 1e5 and -5 are refused, 12.345 is cut, Devanagari digits are read', async () => {
    renderDrawer()
    const input = screen.getByLabelText('recordPayment.drawer.amountLabel') as HTMLInputElement
    const shown = ['50', '1e5', '-5', '12.345', '१२५'].map((v) => {
      fireEvent.change(input, { target: { value: v } })
      return input.value
    })
    expect(shown).toEqual(['50', '50', '50', '12.34', '125'])
    await act(async () => {})
  })
})

describe('RecordPaymentDrawer paid date (FIN-3.2)', () => {
  beforeEach(resetAll)

  it('reads a currency refusal (#2212) in plain words, not the server text', async () => {
    outcomes = [{ err: Object.assign(new Error('raw'), { response: { status: 400, data: { code: 'PAYMENT_CURRENCY_MISMATCH', message: 'Currency mismatch: raw' } } }) }]
    renderDrawer()
    await submit()
    expect(screen.getByText('financeErrors.paymentCurrencyMismatch')).toBeTruthy()
    expect(screen.queryByText(/Currency mismatch: raw/)).toBeNull()
  })

  it("refuses a paid date after the school's today and records nothing", async () => {
    renderDrawer()
    const date = document.getElementById('record-payment-date') as HTMLInputElement
    expect(date.max).toBe(date.value)
    // happy-dom clears a value above `max`; the JS check is what is under test.
    date.removeAttribute('max')
    fireEvent.change(date, { target: { value: '2099-01-01' } })

    expect(screen.getByRole('alert').textContent).toBe('recordPayment.paidDateFuture')
    expect(recordButton()?.disabled).toBe(true)
    await submit()
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('a cleared paid date is refused, never sent as an empty string', async () => {
    renderDrawer()
    const date = document.getElementById('record-payment-date') as HTMLInputElement
    fireEvent.change(date, { target: { value: '' } })

    expect(screen.getByRole('alert').textContent).toBe('recordPayment.paidDateRequired')
    expect(recordButton()?.disabled).toBe(true)
    await submit()
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('shows the chosen day in the tenant format; the value stays ISO (FIN-5 drawer date)', async () => {
    calendar = { calendarSystem: 'gregorian', enableDualDateDisplay: false, dateFormat: 'DD/MM/YYYY' }
    renderDrawer()
    const date = document.getElementById('record-payment-date') as HTMLInputElement
    fireEvent.change(date, { target: { value: '2026-01-15' } })
    expect(date.value).toBe('2026-01-15')
    expect(screen.getByTestId('record-payment-date-tenant').textContent).toBe('15/01/2026')
    await act(async () => {})
  })

  it('a Bikram Sambat tenant picks the day on the BS calendar, labelled by the field', async () => {
    calendar = { calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, dateFormat: 'DD/MM/YYYY' }
    renderDrawer()
    const trigger = document.getElementById('record-payment-date') as HTMLElement
    expect(trigger.tagName).toBe('BUTTON')
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
    expect(screen.getByLabelText('recordPayment.drawer.dateLabel')).toBe(trigger)
    expect(screen.getByTestId('record-payment-date-tenant').textContent).toMatch(/^\d{1,2} \w+ 208\d · \d{2}\/\d{2}\/\d{4}$/)
    await act(async () => {})
  })

  it('a past paid date is accepted', async () => {
    renderDrawer()
    const date = document.getElementById('record-payment-date') as HTMLInputElement
    fireEvent.change(date, { target: { value: '2026-01-15' } })
    expect(screen.queryByRole('alert')).toBeNull()
    await act(async () => {})
  })
})

describe('RecordPaymentDrawer request-bound key and truthful panel (FIN-3.5)', () => {
  beforeEach(resetAll)
  afterEach(() => vi.useRealTimers())

  const amountField = () => screen.getByLabelText('recordPayment.drawer.amountLabel') as HTMLInputElement
  const panelText = () => document.body.textContent ?? ''

  it('the audit case: 2,000 due, 1,000 committed then the answer is lost — shown as recorded, nothing posted twice', async () => {
    invoice = { ...invoice, amountDue: 2000 }
    outcomes = ['fail']
    rereads = [
      {
        invoice: { amountDue: 1000 },
        payments: [{ id: 'pay-9', amount: 1000, gateway: 'cash', status: 'completed', receiptNumber: 'RCP-0009' }],
      },
    ]
    renderDrawer()
    fireEvent.change(amountField(), { target: { value: '1000' } })
    await submit()

    expect(recordedDtos).toHaveLength(1)
    expect(screen.getByText('RCP-0009')).toBeTruthy()
    expect(panelText()).toContain('recordPayment.drawer.doneRemains{"amount":"1000"}')
    expect(panelText()).toContain('recordPayment.drawer.recoveredNote')
    invoice = { ...invoice, amountDue: 5000 }
  })

  it('not on the invoice yet: the form is locked and only the same request can go again, under the same key', async () => {
    invoice = { ...invoice, amountDue: 2000 }
    outcomes = ['fail', { pay: { amount: 1000, receiptNumber: 'RCP-0010' } }]
    rereads = [
      { invoice: { amountDue: 2000 }, payments: [] },
      { invoice: { amountDue: 1000 }, payments: [] },
    ]
    renderDrawer()
    fireEvent.change(amountField(), { target: { value: '1000' } })
    await submit()

    expect(screen.getByRole('alert').textContent).toBe('recordPayment.drawer.mayBeRecorded')
    expect(screen.getByRole('status').textContent).toBe('recordPayment.drawer.notFoundYet')
    expect(amountField().disabled).toBe(true)
    expect((document.getElementById('record-payment-note') as HTMLTextAreaElement).disabled).toBe(true)

    await submit()
    expect(recordedDtos.map((d) => d.amount)).toEqual([1000, 1000])
    expect(keys()[1]).toBe(keys()[0])
    expect(panelText()).toContain('recordPayment.drawer.doneRemains{"amount":"1000"}')
    invoice = { ...invoice, amountDue: 5000 }
  })

  it('changing the request after a lost answer needs an explicit confirm, then goes out as a new payment', async () => {
    outcomes = ['fail', 'ok']
    renderDrawer()
    fireEvent.change(amountField(), { target: { value: '1000' } })
    await submit()

    await press(button(/^recordPayment\.drawer\.changePayment/))
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toContain('recordPayment.drawer.changeWarning')
    expect(recordedDtos).toHaveLength(1)
    await press(button(/^recordPayment\.drawer\.changeKeep/))
    expect(amountField().disabled).toBe(true)

    await press(button(/^recordPayment\.drawer\.changePayment/))
    await press(button(/^recordPayment\.drawer\.changeConfirm/))
    expect(amountField().disabled).toBe(false)
    fireEvent.change(amountField(), { target: { value: '600' } })
    await submit()

    expect(recordedDtos.map((d) => d.amount)).toEqual([1000, 600])
    expect(keys()[1]).not.toBe(keys()[0])
  })

  it('when the invoice cannot be read again, Record stays off until a check succeeds', async () => {
    outcomes = ['fail', 'ok']
    rereads = ['error', { invoice: { amountDue: 5000 }, payments: [] }]
    renderDrawer()
    await submit()

    expect(screen.getByRole('status').textContent).toBe('recordPayment.drawer.checkFailed')
    expect(recordButton()).toBeUndefined()
    await press(button(/^recordPayment\.drawer\.checkAgain/))
    expect(screen.getByRole('status').textContent).toBe('recordPayment.drawer.notFoundYet')
    await submit()
    expect(keys()[1]).toBe(keys()[0])
  })

  it("an untouched paid date does not move across the school's midnight while a request is held", async () => {
    timezone = 'Asia/Kathmandu'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-12T18:14:50Z')) // 23:59:50 in Kathmandu
    outcomes = ['fail', 'ok']
    onCall = () => {
      if (recordedDtos.length === 1) vi.setSystemTime(new Date('2026-11-12T18:15:20Z')) // 00:00:20 next day
    }
    renderDrawer()
    await submit()
    await submit()

    expect(recordedDtos.map((d) => d.paidDate)).toEqual(['2026-11-12', '2026-11-12'])
    expect(keys()[1]).toBe(keys()[0])
  })

  it('the success panel shows what the server recorded and the remaining due it reports', async () => {
    // The server answered with an earlier, committed 1,000 for this request.
    outcomes = [{ pay: { amount: 1000, receiptNumber: 'RCP-0009', paidAt: '2026-11-10T00:00:00.000Z' } }]
    rereads = [{ invoice: { amountDue: 4000 }, payments: [] }]
    renderDrawer()
    fireEvent.change(amountField(), { target: { value: '600' } })
    await submit()

    expect(screen.getByText('1000')).toBeTruthy()
    expect(screen.queryByText('600')).toBeNull()
    expect(screen.getByText('RCP-0009')).toBeTruthy()
    expect(panelText()).toContain('recordPayment.drawer.doneRemains{"amount":"4000"}')
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("uses the response's invoiceAmountDue when the server sends it", async () => {
    outcomes = [{ pay: { amount: 600, invoiceAmountDue: 1400 } }]
    renderDrawer()
    fireEvent.change(amountField(), { target: { value: '600' } })
    await submit()

    expect(panelText()).toContain('recordPayment.drawer.doneRemains{"amount":"1400"}')
    expect(rereadInvoice).not.toHaveBeenCalled()
  })

  it.each(['IDEMPOTENCY_KEY_REUSED', 'PAYMENT_IDEMPOTENCY_KEY_VOIDED'])(
    "%s shows the server's message and the next press records under a new key",
    async (code) => {
      outcomes = [{ err: apiError(code, 'The server says no.') }, 'ok']
      renderDrawer()
      await submit()

      expect(screen.getByRole('alert').textContent).toContain('The server says no.')
      expect(screen.getByRole('alert').textContent).toContain('recordPayment.allocation.voidedKeyRetry')
      await submit()
      expect(keys()[1]).not.toBe(keys()[0])
    },
  )

  it('a request still in flight says so, checks the invoice and keeps its key', async () => {
    outcomes = [{ err: apiError('IDEMPOTENCY_REQUEST_IN_FLIGHT', 'busy') }, 'ok']
    renderDrawer()
    await submit()

    expect(screen.getByRole('alert').textContent).toBe('recordPayment.drawer.inFlight')
    expect(rereadInvoice).toHaveBeenCalled()
    await submit()
    expect(keys()[1]).toBe(keys()[0])
  })
})

describe('RecordPaymentDrawer keeps an unanswered request across closing', () => {
  beforeEach(resetAll)

  const amountField = () => screen.getByLabelText('recordPayment.drawer.amountLabel') as HTMLInputElement
  const reopen = async (setOpen: (open: boolean) => void) => {
    await act(async () => setOpen(false))
    await act(async () => setOpen(true))
  }
  const loseAnswer = async (reread: Reread) => {
    outcomes = ['fail', 'ok']
    rereads = [reread]
    const view = renderDrawer()
    fireEvent.change(amountField(), { target: { value: '1000' } })
    await submit()
    return view
  }

  it.each([
    ['the invoice could not be read', 'error' as Reread],
    ['the payment is not on the invoice yet', { invoice: { amountDue: 5000 }, payments: [] } as Reread],
  ])('closed and reopened after a lost answer (%s): the same key goes again', async (_, reread) => {
    const { setOpen } = await loseAnswer(reread)
    rereads = [{ invoice: { amountDue: 5000 }, payments: [] }]
    await reopen(setOpen)

    expect(amountField().value).toBe('1000')
    expect(amountField().disabled).toBe(true)
    expect(screen.queryByText('recordPayment.drawer.payEverything')).toBeNull()
    await submit()
    expect(recordedDtos).toHaveLength(2)
    expect(recordedDtos[1]).toEqual(recordedDtos[0])
  })

  it('leaving the page and coming back keeps the key too', async () => {
    await loseAnswer('error')
    cleanup()
    rereads = [{ invoice: { amountDue: 5000 }, payments: [] }]
    await act(async () => void renderDrawer())
    await submit()
    expect(keys()[1]).toBe(keys()[0])
  })

  it('reopening shows the payment as recorded once the invoice has it, and lets it go', async () => {
    knownPayments = []
    const { setOpen } = await loseAnswer('error')
    rereads = [
      {
        invoice: { amountDue: 4000 },
        payments: [{ id: 'pay-9', amount: 1000, gateway: 'cash', status: 'completed', receiptNumber: 'RCP-0009' }],
      },
    ]
    await reopen(setOpen)
    expect(screen.getByText('RCP-0009')).toBeTruthy()

    await reopen(setOpen)
    await submit()
    expect(keys()[1]).not.toBe(keys()[0])
  })

  it('a refused first try is not held', async () => {
    outcomes = [{ err: apiError('SOME_REFUSAL', 'No.') }, 'ok']
    const { setOpen } = renderDrawer()
    await submit()
    await reopen(setOpen)
    expect(amountField().disabled).toBe(false)
  })

  it('another invoice is not locked by it', async () => {
    await loseAnswer('error')
    cleanup()
    invoice = { ...invoice, id: 'inv-2' }
    renderDrawer()
    expect(amountField().disabled).toBe(false)
  })

  it('confirming a change lets the held request go', async () => {
    const { setOpen } = await loseAnswer({ invoice: { amountDue: 5000 }, payments: [] })
    await press(button(/^recordPayment\.drawer\.changePayment/))
    await press(button(/^recordPayment\.drawer\.changeConfirm/))
    await reopen(setOpen)
    expect(amountField().disabled).toBe(false)
  })
})

describe('RecordPaymentDrawer and a payment held at the counter', () => {
  beforeEach(resetAll)

  it('records nothing for a student whose counter payment is unanswered', async () => {
    invoice = { ...invoice, studentId: 's1' }
    holdPayment('school-1', { dto: { invoiceId: 'inv-9', gateway: 'cash', amount: 100 }, key: 'k', from: 'counter', students: ['s1'] })
    renderDrawer()
    expect(screen.getByRole('alert').textContent).toBe('heldPayment.atCounter')
    expect(recordButton()?.disabled).toBe(true)
  })
})

describe('RecordPaymentDrawer with no connection', () => {
  beforeEach(resetAll)
  afterEach(() => vi.restoreAllMocks())

  it('says a connection is needed, and sends and keeps nothing', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    renderDrawer()

    expect(screen.getByText('heldPayment.offline')).toBeInTheDocument()
    expect(recordButton()?.disabled).toBe(true)
    await submit()

    expect(mutateAsync).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('ef.held-payments:school-1')).toBeNull()
  })
})
