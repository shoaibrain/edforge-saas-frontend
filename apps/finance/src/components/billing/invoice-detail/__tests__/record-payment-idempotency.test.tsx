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
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Invoice, Payment, RecordManualPaymentDto } from '@edforge/types'

const recordedDtos: RecordManualPaymentDto[] = []
/** Queue of outcomes for successive mutateAsync calls; defaults to success. */
type Outcome = 'ok' | 'fail' | { pay: Partial<Payment> } | { err: unknown }
let outcomes: Outcome[] = []

const payment = {
  id: 'pay-1',
  receiptNumber: 'RCP-0001',
} as Payment

const mutateAsync = vi.fn(async (dto: RecordManualPaymentDto): Promise<Payment> => {
  recordedDtos.push(dto)
  const outcome = outcomes[recordedDtos.length - 1]
  if (outcome === 'fail') throw new Error('network timeout')
  if (outcome && typeof outcome === 'object' && 'err' in outcome) throw outcome.err
  if (outcome && typeof outcome === 'object' && 'pay' in outcome) return { ...payment, ...outcome.pay } as Payment
  return payment
})

const apiError = (code: string, message: string) =>
  Object.assign(new Error(message), { response: { status: 409, data: { code, message } } })

vi.mock('@edforge/finance-services', () => ({
  useRecordManualPayment: () => ({ mutateAsync, isPending: false }),
}))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}))

vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ format: (n: number) => String(n), formatCompact: (n: number) => String(n) }),
}))

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({
    currency: 'NPR',
    calendarSystem: 'gregorian',
    enableDualDateDisplay: false,
  }),
}))

vi.mock('../../../../hooks/useCurrentUserName', () => ({
  useCurrentUserName: () => null,
}))

import { RecordPaymentDrawer } from '../RecordPaymentDrawer'

const invoice = {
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

async function submit() {
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'recordPayment.drawer.recordAmount' })
    )
  })
}

const keys = () => recordedDtos.map((dto) => dto.idempotencyKey)

describe('RecordPaymentDrawer idempotency key (#501)', () => {
  beforeEach(() => {
    cleanup()
    recordedDtos.length = 0
    outcomes = []
    mutateAsync.mockClear()
  })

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
  it('keeps only a valid amount: 1e5 and -5 are refused, 12.345 is cut, Devanagari digits are read', () => {
    renderDrawer()
    const input = screen.getByLabelText('recordPayment.drawer.amountLabel') as HTMLInputElement
    const shown = ['50', '1e5', '-5', '12.345', '१२५'].map((v) => {
      fireEvent.change(input, { target: { value: v } })
      return input.value
    })
    expect(shown).toEqual(['50', '50', '50', '12.34', '125'])
  })
})

describe('RecordPaymentDrawer paid date (FIN-3.2)', () => {
  beforeEach(() => {
    cleanup()
    recordedDtos.length = 0
    outcomes = []
    mutateAsync.mockClear()
  })

  it("refuses a paid date after the school's today and records nothing", async () => {
    renderDrawer()
    const date = document.getElementById('record-payment-date') as HTMLInputElement
    expect(date.max).toBe(date.value)
    fireEvent.change(date, { target: { value: '2099-01-01' } })

    expect(screen.getByRole('alert').textContent).toBe('recordPayment.paidDateFuture')
    const record = screen.getByRole('button', { name: 'recordPayment.drawer.recordAmount' }) as HTMLButtonElement
    expect(record.disabled).toBe(true)
    await submit()
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('a past paid date is accepted', () => {
    renderDrawer()
    const date = document.getElementById('record-payment-date') as HTMLInputElement
    fireEvent.change(date, { target: { value: '2026-01-15' } })
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('RecordPaymentDrawer request-bound key and truthful panel (FIN-3.5)', () => {
  beforeEach(() => {
    cleanup()
    recordedDtos.length = 0
    outcomes = []
    mutateAsync.mockClear()
  })

  const amountField = () => screen.getByLabelText('recordPayment.drawer.amountLabel') as HTMLInputElement

  it('a timed-out submit followed by an edited amount is a new request with a new key', async () => {
    outcomes = ['fail', 'ok']
    renderDrawer()
    fireEvent.change(amountField(), { target: { value: '600' } })
    await submit()
    fireEvent.change(amountField(), { target: { value: '1000' } })
    await submit()

    expect(recordedDtos.map((d) => d.amount)).toEqual([600, 1000])
    expect(keys()[1]).not.toBe(keys()[0])
  })

  it('the success panel shows what the server recorded, not what the form held', async () => {
    // The server answered with an earlier, committed 1,000 for this request.
    outcomes = [{ pay: { amount: 1000, receiptNumber: 'RCP-0009', paidAt: '2026-11-10T00:00:00.000Z' } }]
    renderDrawer()
    fireEvent.change(amountField(), { target: { value: '600' } })
    await submit()

    expect(screen.getByText('1000')).toBeTruthy()
    expect(screen.queryByText('600')).toBeNull()
    expect(screen.getByText('RCP-0009')).toBeTruthy()
    // 5,000 due less the server's 1,000 leaves some due, so not "paid in full".
    expect(screen.getByText(/recordPayment\.drawer\.doneRemains/)).toBeTruthy()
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

  it('a request still in flight says so and keeps its key', async () => {
    outcomes = [{ err: apiError('IDEMPOTENCY_REQUEST_IN_FLIGHT', 'busy') }, 'ok']
    renderDrawer()
    await submit()

    expect(screen.getByRole('alert').textContent).toBe('recordPayment.drawer.inFlight')
    await submit()
    expect(keys()[1]).toBe(keys()[0])
  })
})

