/**
 * FIN-7.4: with refund approval on and the amount above the threshold, the
 * refund dialog sends a refund request instead of refunding; a 403
 * REFUND_APPROVAL_REQUIRED from a direct refund turns it into one, prefilled;
 * a 503 REFUND_APPROVAL_POLICY_UNAVAILABLE offers a retry.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import type { CreateRefundDto, CreateRefundRequestDto, Payment, RefundApprovalPolicy } from '@edforge/types'

vi.mock('@edforge/finance-services', () => ({
  usePayment: () => ({ data: undefined, refetch: vi.fn(async () => ({ data: undefined })) }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', dateFormat: 'YYYY-MM-DD', calendarSystem: 'gregorian', locale: 'en-US' }),
}))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ format: (n: number) => `NPR ${n}` }) }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => `${k}${o?.threshold ? `:${o.threshold}` : ''}`,
  }),
}))
vi.mock('framer-motion', () => ({
  motion: { div: ({ children, initial: _i, animate: _a, exit: _e, ...rest }: Record<string, unknown>) => <div {...rest}>{children as React.ReactNode}</div> },
}))

import { RefundPaymentDialog, requestInvoiceTargets } from '../RefundPaymentDialog'
import { refundApprovalPolicyOf, refundNeedsApproval } from '../../../../lib/tenant-settings'

const payment = (over: Partial<Payment> = {}): Payment =>
  ({
    id: 'pay-1',
    invoiceId: 'inv-1',
    amount: 2000,
    gateway: 'cash',
    status: 'completed',
    paidAt: '2026-11-01T00:00:00.000Z',
    createdAt: '2026-11-01T00:00:00.000Z',
    refunds: [],
    ...over,
  }) as unknown as Payment

const ON: RefundApprovalPolicy = { enabled: true, threshold: 1000 }
const amountField = () => document.getElementById('refund-amount') as HTMLInputElement
const reasonField = () => document.getElementById('refund-reason') as HTMLTextAreaElement
const submitButton = () =>
  screen
    .getAllByRole('button')
    .find((b) => /refundRequests\.requestApproval|paymentsList\.refund(Payment|Partial)/.test(b.textContent ?? '')) as HTMLButtonElement

function renderDialog({
  p = payment(),
  policy = ON as RefundApprovalPolicy | null,
  onConfirm = vi.fn(async (_d: CreateRefundDto) => {}),
  onRequestApproval = vi.fn(async (_d: CreateRefundRequestDto) => {}) as (d: CreateRefundRequestDto) => Promise<void>,
  noRequest = false,
} = {}) {
  render(
    <RefundPaymentDialog
      payment={p}
      schoolId="school-1"
      isPending={false}
      onConfirm={onConfirm}
      onCancel={vi.fn()}
      approvalPolicy={policy}
      onRequestApproval={noRequest ? undefined : onRequestApproval}
    />,
  )
  fireEvent.change(reasonField(), { target: { value: 'Charged twice' } })
  return { onConfirm, onRequestApproval }
}

const refused = (status: number, code: string, params: Record<string, unknown> = {}) =>
  Object.assign(new Error('x'), { response: { status, data: { code, message: 'server text', params } } })

beforeEach(() => vi.stubGlobal('crypto', { randomUUID: () => `k-${Math.random()}` }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('refund approval policy', () => {
  it('reads the setting: absent is off, a missing threshold is 0', () => {
    expect(refundApprovalPolicyOf({})).toEqual({ enabled: false, threshold: 0 })
    expect(refundApprovalPolicyOf({ policies: { refundApprovalEnabled: true } })).toEqual({ enabled: true, threshold: 0 })
    expect(refundApprovalPolicyOf({ policies: { refundApprovalEnabled: 'yes', refundApprovalThreshold: -5 } })).toEqual({ enabled: false, threshold: 0 })
    expect(refundApprovalPolicyOf({ policies: { refundApprovalEnabled: true, refundApprovalThreshold: 1000 } })).toEqual(ON)
  })

  it('above the threshold needs approval; equal passes; off never does', () => {
    expect(refundNeedsApproval(ON, 1000)).toBe(false)
    expect(refundNeedsApproval(ON, 1000.01)).toBe(true)
    expect(refundNeedsApproval({ enabled: false, threshold: 0 }, 5000)).toBe(false)
    expect(refundNeedsApproval(null, 5000)).toBe(false)
  })

  it('a request names the payment invoice, or one of its invoice targets', () => {
    expect(requestInvoiceTargets(payment())).toEqual([{ invoiceId: 'inv-1' }])
    expect(
      requestInvoiceTargets(
        payment({
          invoiceId: null,
          applications: [
            { targetType: 'opening_balance', amount: 100 },
            { targetType: 'invoice', invoiceId: 'inv-2', amount: 300 },
          ],
        }),
      ),
    ).toEqual([{ invoiceId: 'inv-2', amount: 300 }])
  })
})

describe('RefundPaymentDialog — refund approval', () => {
  it('above the threshold offers Request approval and sends the request, not a refund', async () => {
    const { onConfirm, onRequestApproval } = renderDialog()
    expect(submitButton().textContent).toBe('refundRequests.requestApproval')
    expect(screen.getByTestId('refund-approval-notice').textContent).toBe('refundRequests.needsApproval:NPR 1000')
    await act(async () => fireEvent.click(submitButton()))
    expect(onConfirm).not.toHaveBeenCalled()
    expect(onRequestApproval).toHaveBeenCalledWith({ paymentId: 'pay-1', invoiceId: 'inv-1', amount: 2000, reason: 'Charged twice' })
  })

  it('at the threshold, or with the setting off or unknown, the refund is direct', async () => {
    const { onConfirm, onRequestApproval } = renderDialog()
    fireEvent.change(amountField(), { target: { value: '1000' } })
    expect(submitButton().textContent).toBe('paymentsList.refundPartial')
    await act(async () => fireEvent.click(submitButton()))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onRequestApproval).not.toHaveBeenCalled()
    cleanup()
    renderDialog({ policy: null })
    expect(submitButton().textContent).toBe('paymentsList.refundPayment')
    expect(screen.queryByTestId('refund-approval-notice')).toBeNull()
  })

  it('a 403 REFUND_APPROVAL_REQUIRED turns the dialog into a request, keeping amount and reason', async () => {
    const onConfirm = vi.fn(async () => {
      throw refused(403, 'REFUND_APPROVAL_REQUIRED', { amount: 2000, threshold: 500, currency: 'NPR' })
    })
    const { onRequestApproval } = renderDialog({ policy: { enabled: false, threshold: 0 }, onConfirm })
    await act(async () => fireEvent.click(submitButton()))
    expect(screen.getByRole('alert').textContent).toBe('refundRequests.approvalRequired:NPR 500')
    expect(submitButton().textContent).toBe('refundRequests.requestApproval')
    expect(amountField().value).toBe('2000')
    await act(async () => fireEvent.click(submitButton()))
    expect(onRequestApproval).toHaveBeenCalledWith(expect.objectContaining({ amount: 2000, reason: 'Charged twice' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('without a request path the 403 is explained and nothing is offered', async () => {
    const onConfirm = vi.fn(async () => {
      throw refused(403, 'REFUND_APPROVAL_REQUIRED', { threshold: 500 })
    })
    renderDialog({ policy: null, onConfirm, noRequest: true })
    await act(async () => fireEvent.click(submitButton()))
    expect(screen.getByRole('alert').textContent).toBe('refundRequests.approvalRequiredNoRequest:NPR 500')
    expect(submitButton().textContent).toBe('paymentsList.refundPayment')
  })

  it('a 503 REFUND_APPROVAL_POLICY_UNAVAILABLE offers a retry with the same key', async () => {
    const keys: string[] = []
    const onConfirm = vi.fn(async (d: CreateRefundDto) => {
      keys.push(d.idempotencyKey ?? '')
      if (keys.length === 1) throw refused(503, 'REFUND_APPROVAL_POLICY_UNAVAILABLE')
    })
    renderDialog({ policy: null, onConfirm })
    await act(async () => fireEvent.click(submitButton()))
    expect(screen.getByRole('alert').textContent).toContain('refundRequests.policyUnavailable')
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'refundRequests.retry' })))
    expect(keys).toHaveLength(2)
    expect(keys[1]).toBe(keys[0])
  })

  it('a refused request says why; a failed one offers a retry', async () => {
    const onRequestApproval = vi
      .fn()
      .mockRejectedValueOnce(refused(400, 'INVALID_REFUND_TARGET'))
      .mockRejectedValueOnce(Object.assign(new Error('net'), {}))
      .mockResolvedValueOnce(undefined)
    renderDialog({ onRequestApproval })
    await act(async () => fireEvent.click(submitButton()))
    expect(screen.getByRole('alert').textContent).toBe('refundRequests.refused.invalidTarget')
    expect(screen.queryByRole('button', { name: 'refundRequests.retry' })).toBeNull()
    await act(async () => fireEvent.click(submitButton()))
    expect(screen.getByRole('alert').textContent).toContain('refundRequests.createFailed')
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'refundRequests.retry' })))
    expect(onRequestApproval).toHaveBeenCalledTimes(3)
  })

  it('a payment over several invoices asks which invoice the request is for', async () => {
    const family = payment({
      invoiceId: null,
      applications: [
        { targetType: 'invoice', invoiceId: 'inv-1', amount: 1200 },
        { targetType: 'invoice', invoiceId: 'inv-2', amount: 800 },
      ],
    })
    const { onRequestApproval } = renderDialog({ p: family })
    fireEvent.change(screen.getByLabelText('refundRequests.invoiceLabel'), { target: { value: 'inv-2' } })
    await act(async () => fireEvent.click(submitButton()))
    expect(onRequestApproval).toHaveBeenCalledWith(expect.objectContaining({ invoiceId: 'inv-2' }))
  })

  it('a payment with no invoice cannot be requested', () => {
    renderDialog({ p: payment({ invoiceId: null, applications: [{ targetType: 'opening_balance', amount: 2000 }] }) })
    expect(submitButton().disabled).toBe(true)
    expect(screen.getByText('refundRequests.blocked.noInvoice')).toBeTruthy()
  })
})
