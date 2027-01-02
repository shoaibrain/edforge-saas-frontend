/**
 * FIN-3.7: the refund dialog prefills what is left, says why Refund is
 * disabled, keys each request, explains the server's refusals and re-reads
 * the payment, and states that the refunded amount becomes due again.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react'
import type { CreateRefundDto, Payment } from '@edforge/types'

const h = vi.hoisted(() => ({
  bill: {} as { data?: unknown; isError: boolean; refetch: () => void },
  fresh: undefined as unknown,
  receipt: undefined as unknown,
  refetch: vi.fn(),
}))

vi.mock('@edforge/finance-services', () => ({
  usePaymentReceipt: () => ({ data: h.receipt }),
  useInvoice: () => h.bill,
  usePayment: () => ({ data: h.fresh, refetch: h.refetch }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', dateFormat: 'YYYY-MM-DD', calendarSystem: 'gregorian', locale: 'en-US' }),
}))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ format: (n: number) => `NPR ${n}`, formatWhole: (n: number) => `NPR ${n}` }) }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      `${k}${o?.amount ? `:${o.amount}` : ''}${typeof o?.status === 'string' ? `|${o.status}` : ''}`,
  }),
}))

import { RefundPaymentDialog, refundableOf } from '../RefundPaymentDialog'

const payment = (over: Partial<Payment> = {}): Payment =>
  ({
    id: 'pay-1',
    amount: 500,
    gateway: 'cash',
    status: 'partially_refunded',
    paidAt: '2026-11-01T00:00:00.000Z',
    createdAt: '2026-11-01T00:00:00.000Z',
    refunds: [{ id: 'r1', amount: 100, status: 'completed' }],
    ...over,
  }) as unknown as Payment

const amountField = () => document.getElementById('refund-amount') as HTMLInputElement
const reasonField = () => document.getElementById('refund-reason') as HTMLTextAreaElement
const refundButton = () => screen.getByTestId('refund-submit') as HTMLButtonElement
/** Press the sheet's button, then its confirm. */
const pressRefund = async () => {
  await act(async () => fireEvent.click(refundButton()))
  await act(async () =>
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /refundSheet\.refund/ })),
  )
}

function renderDialog(onConfirm = vi.fn(async (_d: CreateRefundDto) => {})) {
  render(
    <RefundPaymentDialog approver="Head" payment={payment()} schoolId="school-1" isPending={false} onConfirm={onConfirm} onCancel={vi.fn()} />,
  )
  return onConfirm
}

beforeEach(() => {
  h.bill = { data: { amountDue: 0, status: 'paid' }, isError: false, refetch: vi.fn() }
  h.fresh = undefined
  h.receipt = undefined
  h.refetch.mockReset()
  sessionStorage.clear()
})
afterEach(cleanup)

describe('RefundPaymentDialog', () => {
  it('refundableOf counts only completed refunds', () => {
    expect(refundableOf(payment())).toBe(400)
    expect(refundableOf(payment({ refunds: [{ amount: 100, status: 'pending' }] as never }))).toBe(500)
  })

  it('prefills what is left (400), not the original 500, and the confirm says the amount becomes due again', async () => {
    renderDialog()
    expect(amountField().value).toBe('400')
    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
    await act(async () => fireEvent.click(refundButton()))
    expect(screen.getByRole('dialog').textContent).toContain('paymentsList.refundConsequence')
  })

  it('prefills from the fresh read of the payment when it differs from the list', () => {
    h.fresh = payment({ refunds: [{ id: 'r1', amount: 100, status: 'completed' }, { id: 'r2', amount: 150, status: 'completed' }] as never })
    renderDialog()
    expect(amountField().value).toBe('250')
  })

  it('says why Refund is disabled: no reason, then too much', () => {
    renderDialog()
    expect(refundButton().disabled).toBe(true)
    expect(screen.getByText('paymentsList.refundBlocked.reason')).toBeTruthy()

    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
    fireEvent.change(amountField(), { target: { value: '450' } })
    expect(refundButton().disabled).toBe(true)
    expect(screen.getByText('paymentsList.exceedsRefundable:NPR 400')).toBeTruthy()

    fireEvent.change(amountField(), { target: { value: '400' } })
    expect(refundButton().disabled).toBe(false)
  })

  it('nothing left to refund is said, and Refund stays disabled', () => {
    h.fresh = payment({ refunds: [{ id: 'r1', amount: 500, status: 'completed' }] as never })
    renderDialog()
    expect(screen.getByText('paymentsList.refundBlocked.nothingLeft')).toBeTruthy()
    expect(refundButton().disabled).toBe(true)
  })

  it('sends a key; a retry of the same request reuses it, an edited one gets a new key', async () => {
    const calls: CreateRefundDto[] = []
    const onConfirm = vi.fn(async (d: CreateRefundDto) => {
      calls.push(d)
      if (calls.length === 1) throw new Error('network timeout')
    })
    renderDialog(onConfirm)
    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
    await pressRefund()
    await pressRefund()
    fireEvent.change(amountField(), { target: { value: '300' } })
    await pressRefund()

    expect(calls.map((c) => c.amount)).toEqual([400, 400, 300])
    expect(calls[0].idempotencyKey).toBeTruthy()
    expect(calls[1].idempotencyKey).toBe(calls[0].idempotencyKey)
    expect(calls[2].idempotencyKey).not.toBe(calls[0].idempotencyKey)
  })

  it('keys the same refund made again, once the first one shows on the payment, as a new one', async () => {
    const keys: (string | undefined)[] = []
    const lost = vi.fn(async (d: CreateRefundDto) => {
      keys.push(d.idempotencyKey)
      throw new Error('network timeout')
    })
    const send = async () => {
      fireEvent.change(amountField(), { target: { value: '100' } })
      fireEvent.change(reasonField(), { target: { value: 'Bus fee' } })
      await pressRefund()
    }
    renderDialog(lost)
    await send()
    cleanup()
    h.fresh = payment({ refunds: [{ id: 'r1', amount: 100, status: 'completed' }, { id: 'r2', amount: 100, status: 'completed' }] as never })
    renderDialog(lost)
    await send()
    expect(keys[1]).not.toBe(keys[0])
  })

  it("a refusal states the server's refundable amount, not the figure the dialog opened with", async () => {
    const refusal = Object.assign(new Error('x'), {
      response: {
        status: 400,
        data: {
          code: 'PAYMENT_REFUND_EXCEEDS_AMOUNT',
          message: 'Refund amount (400) exceeds refundable amount (300)',
          params: { refundAmount: 400, refundableAmount: 300 },
        },
      },
    })
    renderDialog(vi.fn(async () => { throw refusal }))
    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
    await pressRefund()

    expect(screen.getByRole('alert').textContent).toContain('paymentsList.refundRefused.exceeds:NPR 300|status.partially_refunded')
    expect(h.refetch).toHaveBeenCalled()
  })

  it('without params the refusal uses the payment as read again', async () => {
    const reread = payment({ refunds: [{ id: 'r1', amount: 100, status: 'completed' }, { id: 'r2', amount: 100, status: 'completed' }] as never })
    h.refetch.mockResolvedValue({ data: reread })
    const refusal = Object.assign(new Error('x'), {
      response: { status: 400, data: { code: 'PAYMENT_REFUND_EXCEEDS_AMOUNT', message: 'no' } },
    })
    renderDialog(vi.fn(async () => { throw refusal }))
    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
    await pressRefund()

    expect(screen.getByRole('alert').textContent).toContain('paymentsList.refundRefused.exceeds:NPR 300|status.partially_refunded')
  })

  it("asks before paying back, and Don't refund sends nothing", async () => {
    const onConfirm = renderDialog()
    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
    await act(async () => fireEvent.click(refundButton()))
    await act(async () =>
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'paymentsList.refundSheet.dont' })),
    )
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('names the one bill the money goes back from, with nothing to tick while the money rules are off', () => {
    h.receipt = { invoiceNumber: 'INV-7', lineItems: [{ description: 'January tuition', total: 500 }] }
    render(<RefundPaymentDialog approver="Head" payment={payment({ invoiceId: 'inv-7' })} schoolId="school-1" isPending={false} onConfirm={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByText('January tuition')).toBeNull()
    expect(screen.getByText('paymentsList.refundSheet.forBills')).toBeTruthy()
  })

  it('after no answer, closing and opening again keeps the key', async () => {
    const calls: CreateRefundDto[] = []
    const lost = vi.fn(async (d: CreateRefundDto) => {
      calls.push(d)
      throw new Error('network')
    })
    for (let i = 0; i < 2; i++) {
      // A reopened sheet reads the receipt first.
      await act(async () => {
        renderDialog(lost)
      })
      fireEvent.change(reasonField(), { target: { value: 'Closed and reopened' } })
      await pressRefund()
      cleanup()
    }
    expect(calls[1].idempotencyKey).toBe(calls[0].idempotencyKey)
  })

  it('asks the named person only after saying it back', async () => {
    const onConfirm = vi.fn(async () => {})
    render(<RefundPaymentDialog ask approver="Head" payment={payment()} schoolId="school-1" isPending={false} onConfirm={onConfirm} onCancel={vi.fn()} />)
    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
    await act(async () => fireEvent.click(refundButton()))
    expect(onConfirm).not.toHaveBeenCalled()
    await act(async () =>
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /refundSheet\.send/ })),
    )
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('a lost answer claims neither way and offers Try again', async () => {
    renderDialog(vi.fn(async () => { throw new Error('network') }))
    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
    await pressRefund()
    expect(screen.getByRole('alert').textContent).toContain('paymentsList.refundSheet.unknown')
    expect(screen.getByRole('alert').textContent).not.toContain('paymentsList.refundSheet.nothing')
    expect(refundButton().textContent).toBe('paymentsList.refundSheet.tryAgain')
  })

  it("a not-eligible refusal names the payment's current status through its label", async () => {
    h.refetch.mockResolvedValue({ data: payment({ status: 'cancelled' }) })
    const refusal = Object.assign(new Error('x'), {
      response: { status: 400, data: { code: 'PAYMENT_REFUND_NOT_ELIGIBLE', message: 'no' } },
    })
    renderDialog(vi.fn(async () => { throw refusal }))
    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
    await pressRefund()

    expect(screen.getByRole('alert').textContent).toContain('|status.cancelled')
  })

  it('an untouched amount that a fresh read changes is updated, and the dialog says so', () => {
    const { rerender } = render(
      <RefundPaymentDialog approver="Head" payment={payment()} schoolId="school-1" isPending={false} onConfirm={vi.fn()} onCancel={vi.fn()} />,
    )
    expect(amountField().value).toBe('400')
    expect(screen.queryByRole('status')).toBeNull()

    h.fresh = payment({ refunds: [{ id: 'r1', amount: 100, status: 'completed' }, { id: 'r2', amount: 100, status: 'completed' }] as never })
    rerender(<RefundPaymentDialog approver="Head" payment={payment()} schoolId="school-1" isPending={false} onConfirm={vi.fn()} onCancel={vi.fn()} />)

    expect(amountField().value).toBe('300')
    expect(screen.getByRole('status').textContent).toBe('paymentsList.refundAmountUpdated:NPR 300')
  })

  it("another failure shows the server's own message", async () => {
    const failure = Object.assign(new Error('x'), { response: { status: 500, data: { message: 'Storage unavailable' } } })
    renderDialog(vi.fn(async () => { throw failure }))
    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
    await pressRefund()
    expect(screen.getByRole('alert').textContent).toContain('Storage unavailable')
  })

  it('the amount keeps only a valid amount: 1e5 and -5 are refused, 12.345 is cut, Devanagari digits are read (FIN-2.0)', () => {
    renderDialog()
    const shown = ['50', '1e5', '-5', '12.345', '१२५'].map((v) => {
      fireEvent.change(amountField(), { target: { value: v } })
      return amountField().value
    })
    expect(shown).toEqual(['50', '50', '50', '12.34', '125'])
  })

  it('says why it can’t be sent when the connection goes while it is open', () => {
    render(<RefundPaymentDialog approver="Head" payment={payment()} schoolId="school-1" isPending={false} offline="Refunds need a connection." onConfirm={vi.fn()} onCancel={vi.fn()} />)
    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
    expect(refundButton().disabled).toBe(true)
    expect(screen.getByText('Refunds need a connection.')).toBeTruthy()
  })
})

describe('RefundPaymentDialog under the money rules', () => {
  const twoBills = () =>
    payment({
      amount: 500,
      status: 'completed',
      refunds: [],
      targets: [
        { kind: 'invoice', invoiceId: 'inv-1', invoiceNumber: 'INV-1', studentId: 's1', amount: 300 },
        { kind: 'invoice', invoiceId: 'inv-2', invoiceNumber: 'INV-2', studentId: 's2', amount: 200 },
      ],
    } as never)

  function open(rules: boolean, over: Payment) {
    const onConfirm = vi.fn(async (_d: CreateRefundDto) => {})
    render(<RefundPaymentDialog approver="Head" payment={over} schoolId="school-1" rules={rules} isPending={false} onConfirm={onConfirm} onCancel={vi.fn()} />)
    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
    return onConfirm
  }

  it('sends the chosen bills and how the money goes back', async () => {
    const onConfirm = open(true, twoBills())
    expect(amountField().value).toBe('500')
    expect(amountField().readOnly).toBe(true)
    await pressRefund()
    expect(onConfirm.mock.calls[0]![0]).toMatchObject({ amount: 500, returnMethod: 'cash', bills: [{ invoiceId: 'inv-1', amount: 300 }, { invoiceId: 'inv-2', amount: 200 }] })
  })

  it('takes part of one ticked bill, and no more than it took', async () => {
    const onConfirm = open(true, twoBills())
    fireEvent.click(screen.getByRole('checkbox', { name: 'INV-2' }))
    expect(amountField().value).toBe('300')
    fireEvent.change(amountField(), { target: { value: '350' } })
    expect(refundButton().disabled).toBe(true)
    fireEvent.change(amountField(), { target: { value: '120' } })
    fireEvent.click(screen.getByRole('radio', { name: 'paymentsList.refundSheet.ways.bank' }))
    await pressRefund()
    expect(onConfirm.mock.calls[0]![0]).toMatchObject({ amount: 120, returnMethod: 'bank_transfer', bills: [{ invoiceId: 'inv-1', amount: 120 }] })
  })

  it('with no bill ticked, says to choose one', () => {
    open(true, twoBills())
    fireEvent.click(screen.getByRole('checkbox', { name: 'INV-1' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'INV-2' }))
    expect(screen.getByText('paymentsList.refundBlocked.bill')).toBeTruthy()
    expect(refundButton().disabled).toBe(true)
  })

  it('shows the one bill a payment paid as a row to tick, and sends it', async () => {
    h.receipt = { invoiceNumber: 'INV-7', lineItems: [] }
    const onConfirm = open(true, payment({ status: 'completed', refunds: [], invoiceId: 'inv-7' }))
    expect(screen.getByRole('checkbox', { name: 'INV-7' }).getAttribute('aria-checked')).toBe('true')
    await pressRefund()
    expect(onConfirm.mock.calls[0]![0]).toMatchObject({ amount: 500, bills: [{ invoiceId: 'inv-7', amount: 500 }] })
  })

  it('offers a check only for a payment made by check', () => {
    open(true, payment({ gateway: 'cheque' }))
    expect(screen.getByRole('radio', { name: 'paymentsList.refundSheet.ways.check' }).getAttribute('aria-checked')).toBe('true')
  })

  it('with the rules off, shows neither and sends neither', async () => {
    const onConfirm = open(false, twoBills())
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByRole('radio')).toBeNull()
    await pressRefund()
    expect(onConfirm.mock.calls[0]![0]).not.toHaveProperty('bills')
    expect(onConfirm.mock.calls[0]![0]).not.toHaveProperty('returnMethod')
  })
})

describe('RefundPaymentDialog after a lost answer', () => {
  const before = [{ id: 'r1', amount: 100, status: 'completed' }]
  const recorded = payment({ refunds: [...before, { id: 'r2', amount: 100, status: 'completed' }] as never })
  let keys: (string | undefined)[] = []
  const lost = vi.fn(async (d: CreateRefundDto) => {
    keys.push(d.idempotencyKey)
    throw new Error('network timeout')
  })
  const send = async (reason = 'Bus fee') => {
    fireEvent.change(amountField(), { target: { value: '100' } })
    fireEvent.change(reasonField(), { target: { value: reason } })
    await pressRefund()
  }
  /** Lose the answer to a refund of 100, then close the sheet. */
  const loseThenClose = async () => {
    keys = []
    renderDialog(lost)
    await send()
    cleanup()
    h.refetch.mockReset()
  }
  const reopen = async () => {
    await act(async () => {
      renderDialog(lost)
    })
  }

  it('sends the same key from a reopened sheet while the receipt does not show the refund', async () => {
    await loseThenClose()
    h.refetch.mockResolvedValue({ data: payment() })
    await reopen()
    await send('Bus fee, sent again')
    expect(keys[1]).toBe(keys[0])
  })

  it('reads the receipt before a reopened sheet can send', async () => {
    await loseThenClose()
    h.refetch.mockReturnValue(new Promise(() => {}))
    await reopen()
    fireEvent.change(reasonField(), { target: { value: 'Bus fee' } })
    expect(h.refetch).toHaveBeenCalled()
    expect(refundButton().disabled).toBe(true)
    expect(screen.getByText('paymentsList.refundSheet.checking')).toBeTruthy()
  })

  it('sends nothing while that read fails', async () => {
    await loseThenClose()
    h.refetch.mockResolvedValue({ isError: true })
    await reopen()
    fireEvent.change(reasonField(), { target: { value: 'Bus fee' } })
    expect(refundButton().disabled).toBe(true)
    expect(screen.getByText('paymentsList.refundSheet.unread')).toBeTruthy()
  })

  it('says the refund went in once the receipt shows it, and a further one is new', async () => {
    await loseThenClose()
    h.refetch.mockResolvedValue({ data: recorded })
    h.fresh = recorded
    await reopen()
    expect(screen.getByText('paymentsList.refundSheet.lastRecorded:NPR 100')).toBeTruthy()
    await send()
    expect(keys[1]).not.toBe(keys[0])
  })

  it('says a refund was already recorded when the server says its key was used', async () => {
    const used = Object.assign(new Error('x'), { response: { status: 409, data: { code: 'IDEMPOTENCY_KEY_REUSED', message: 'used' } } })
    renderDialog(vi.fn(async () => { throw used }))
    await send()
    expect(screen.getByRole('alert').textContent).toBe('paymentsList.refundSheet.alreadyRecorded')
    expect(screen.queryByText('paymentsList.refundSheet.nothing')).toBeNull()
  })

  it('cannot pay again from the sheet that was told it was already recorded', async () => {
    const used = Object.assign(new Error('x'), { response: { status: 409, data: { code: 'IDEMPOTENCY_KEY_REUSED', message: 'used' } } })
    const onConfirm = renderDialog(vi.fn(async () => { throw used }))
    await send()
    expect(refundButton().disabled).toBe(true)
    await act(async () => fireEvent.click(refundButton()))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('still sends when the tab’s storage is blocked', async () => {
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    const keys: (string | undefined)[] = []
    renderDialog(vi.fn(async (d: CreateRefundDto) => {
      keys.push(d.idempotencyKey)
      throw new Error('network timeout')
    }))
    await send()
    await send()
    expect(keys).toHaveLength(2)
    expect(keys[1]).toBe(keys[0])
    blocked.mockRestore()
  })
})

describe('RefundPaymentDialog and the bill it paid', () => {
  const oneBill = () => payment({ id: 'pay-bill', status: 'completed', refunds: [], invoiceId: 'inv-7' })
  const open = () => {
    render(<RefundPaymentDialog approver="Head" payment={oneBill()} schoolId="school-1" isPending={false} onConfirm={vi.fn()} onCancel={vi.fn()} />)
    fireEvent.change(reasonField(), { target: { value: 'Fee charged twice' } })
  }

  it('holds the refund while the bill is read', () => {
    h.bill = { isError: false, refetch: vi.fn() }
    open()
    expect(refundButton().disabled).toBe(true)
    expect(screen.getByText('paymentsList.refundSheet.billReading')).toBeTruthy()
  })

  it('says a failed read of the bill, holds the refund and reads again', () => {
    const refetch = vi.fn()
    h.bill = { isError: true, refetch }
    open()
    expect(refundButton().disabled).toBe(true)
    expect(screen.getByText('paymentsList.refundSheet.billUnread')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /retry|try again/i }))
    expect(refetch).toHaveBeenCalled()
  })
})
