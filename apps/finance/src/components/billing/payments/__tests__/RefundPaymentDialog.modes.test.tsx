/**
 * FIN-5.8: the refund dialog offers "return money" (default) and "price
 * reduced" while charge adjustments are on, the latter only for a payment
 * made against a single invoice; a 404 CHARGE_ADJUSTMENTS_DISABLED withdraws
 * the option.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react'
import type { CreateRefundDto, Payment } from '@edforge/types'

vi.mock('@edforge/finance-services', () => ({
  usePaymentReceipt: () => ({ data: undefined }),
  useInvoice: () => ({ data: { amountDue: 0, status: 'paid' }, isError: false, refetch: () => {} }),
  usePayment: () => ({ data: undefined, refetch: vi.fn() }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', dateFormat: 'YYYY-MM-DD', calendarSystem: 'gregorian', locale: 'en-US' }),
}))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ format: (n: number) => `NPR ${n}`, formatWhole: (n: number) => `NPR ${n}` }) }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
const approver = vi.hoisted(() => ({ value: true }))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => approver.value }))

import { RefundPaymentDialog } from '../RefundPaymentDialog'
import { canReducePrice } from '../refund-mode'
import { resetChargeAdjustmentsForTests } from '../../../../lib/charge-adjustments'

const single = (over: Partial<Payment> = {}): Payment =>
  ({
    id: 'pay-1',
    invoiceId: 'inv-1',
    amount: 500,
    gateway: 'cash',
    status: 'completed',
    paidAt: '2026-11-01T00:00:00.000Z',
    createdAt: '2026-11-01T00:00:00.000Z',
    refunds: [],
    ...over,
  }) as unknown as Payment

const family = single({
  invoiceId: null,
  applications: [
    { targetType: 'invoice', invoiceId: 'inv-1', amount: 200 },
    { targetType: 'invoice', invoiceId: 'inv-2', amount: 300 },
  ],
})

const reasonField = () => document.getElementById('refund-reason') as HTMLTextAreaElement
const refundButton = () => screen.getByTestId('refund-submit') as HTMLButtonElement
/** Press the sheet's button, then its confirm. */
const pressRefund = async () => {
  await act(async () => fireEvent.click(refundButton()))
  await act(async () =>
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /refundSheet\.refund/ })),
  )
}
const radio = (mode: string) => screen.getByDisplayValue(mode) as HTMLInputElement

function renderDialog(payment: Payment, onConfirm = vi.fn(async (_d: CreateRefundDto) => {})) {
  render(<RefundPaymentDialog approver="Head" payment={payment} schoolId="school-1" isPending={false} onConfirm={onConfirm} onCancel={vi.fn()} />)
  fireEvent.change(reasonField(), { target: { value: 'Discount agreed' } })
  return onConfirm
}

beforeEach(() => {
  sessionStorage.clear()
  vi.stubEnv('PUBLIC_FINANCE_CHARGE_ADJUSTMENTS', 'true')
  resetChargeAdjustmentsForTests()
  approver.value = true
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('RefundPaymentDialog modes (FIN-5.8)', () => {
  it('only a payment on one invoice, with no previous-balance share, can lower the charge', () => {
    expect(canReducePrice(single())).toBe(true)
    expect(canReducePrice(family)).toBe(false)
    expect(
      canReducePrice(single({ applications: [{ targetType: 'opening_balance', amount: 100 }] as Payment['applications'] })),
    ).toBe(false)
  })

  it('defaults to return money and sends no mode', async () => {
    const onConfirm = renderDialog(single())
    expect(radio('return_money').checked).toBe(true)
    expect(screen.getByText('paymentsList.refundMode.return_money.consequence')).toBeTruthy()
    expect(screen.getByText('paymentsList.refundMode.price_reduced.consequence')).toBeTruthy()
    await pressRefund()
    expect(onConfirm.mock.calls[0][0]).not.toHaveProperty('mode')
    expect(onConfirm.mock.calls[0][0].idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('price reduced sends mode and gets its own key', async () => {
    const onConfirm = vi.fn(async (_d: CreateRefundDto) => {
      throw { response: { status: 504 } }
    })
    renderDialog(single(), onConfirm)
    await pressRefund()
    fireEvent.click(radio('price_reduced'))
    await pressRefund()
    await pressRefund()
    const [first, second, retry] = onConfirm.mock.calls.map((c) => c[0])
    expect(first).not.toHaveProperty('mode')
    expect(second).toMatchObject({ amount: 500, reason: 'Discount agreed', mode: 'price_reduced' })
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey)
    expect(retry.idempotencyKey).toBe(second.idempotencyKey)
  })

  it('a multi-invoice payment cannot choose price reduced, and says why', () => {
    renderDialog(family)
    expect(radio('price_reduced').disabled).toBe(true)
    expect(screen.getByText('paymentsList.refundMode.price_reduced.singleInvoiceOnly')).toBeTruthy()
  })

  it('404 CHARGE_ADJUSTMENTS_DISABLED explains, withdraws the option and falls back to return money', async () => {
    const onConfirm = vi.fn(async (_d: CreateRefundDto) => {
      throw { response: { status: 404, data: { code: 'CHARGE_ADJUSTMENTS_DISABLED' } } }
    })
    renderDialog(single(), onConfirm)
    fireEvent.click(radio('price_reduced'))
    await pressRefund()
    expect(screen.getByRole('alert').textContent).toContain('paymentsList.refundRefused.adjustmentsDisabled')
    expect(screen.queryByDisplayValue('price_reduced')).toBeNull()
    await act(async () => fireEvent.click(refundButton()))
    expect(screen.getByRole('dialog').textContent).toContain('paymentsList.refundConsequence')
  })

  it('someone who is not the Principal or a TenantAdmin sees price reduced disabled, and why', () => {
    approver.value = false
    renderDialog(single())
    expect(radio('price_reduced').disabled).toBe(true)
    expect(screen.getByText('paymentsList.refundMode.price_reduced.approverOnly')).toBeTruthy()
  })

  it('403 APPROVER_REQUIRED says the Principal is needed', async () => {
    const onConfirm = vi.fn(async (_d: CreateRefundDto) => {
      throw { response: { status: 403, data: { code: 'APPROVER_REQUIRED', params: { action: 'refund.price_reduced' } } } }
    })
    renderDialog(single(), onConfirm)
    fireEvent.click(radio('price_reduced'))
    await pressRefund()
    expect(screen.getByRole('alert').textContent).toContain('paymentsList.refundRefused.approverRequired')
  })

  it('with the build flag off, offers no choice', async () => {
    vi.stubEnv('PUBLIC_FINANCE_CHARGE_ADJUSTMENTS', 'false')
    renderDialog(single())
    expect(screen.queryByDisplayValue('price_reduced')).toBeNull()
    await act(async () => fireEvent.click(refundButton()))
    expect(screen.getByRole('dialog').textContent).toContain('paymentsList.refundConsequence')
  })
})
