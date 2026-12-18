/**
 * The refund sheet (review screen "Refund a payment", rule C-7): danger words
 * on a gray button with the amount, and a confirm with two equal choices that
 * repeats the consequence. An accountant asks (POST /refunds, nothing moves);
 * the principal or an admin refunds.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { Payment } from '@edforge/types'
import en from '@edforge/i18n/locales/en/payments.json'

const h = vi.hoisted(() => ({ refund: vi.fn(), request: vi.fn(), find: vi.fn(), online: true }))

vi.mock('@edforge/finance-services', () => ({
  useCreateRefund: () => ({ mutateAsync: h.refund, isPending: false }),
  useCreateRefundRequest: () => ({ mutateAsync: h.request, isPending: false }),
  findWaitingRefundRequest: h.find,
}))
vi.mock('@edforge/ui', async (orig) => ({ ...((await orig()) as object), useOnlineStatus: () => h.online }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const text = parent[leaf] as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

import { RefundSheet } from '../RefundSheet'

const S = en.refundSheet
const payment = { id: 'pay-1189', amount: 6300, gateway: 'esewa', status: 'completed', refunds: [] } as unknown as Payment
const money = (n: number) => `NPR ${n.toLocaleString('en-IN')}`
const onDone = vi.fn()

const TWO_BILLS = [
  { invoiceId: 'inv-533', label: 'INV-2083-0533', amount: 4300 },
  { invoiceId: 'inv-412', label: 'INV-2083-0412', amount: 2000 },
]
const ONE_BILL = [{ invoiceId: 'inv-533', label: 'INV-2083-0533', amount: 6300 }]

const open = (proposes: boolean, targets = proposes ? TWO_BILLS : ONE_BILL) =>
  render(
    <RefundSheet
      payment={payment}
      schoolId="school-1"
      receiptNumber="R-1189"
      studentName="Aarav Sharma"
      payer="Sarita Sharma"
      targets={targets}
      proposes={proposes}
      money={money}
      onDone={onDone}
      onClose={vi.fn()}
    />,
  )

const fill = (amount: string, why: string) => {
  fireEvent.change(screen.getByLabelText(new RegExp(S.amount)), { target: { value: amount } })
  fireEvent.change(screen.getByLabelText(new RegExp(S.why.replace(/[()]/g, '.'))), { target: { value: why } })
}

beforeEach(() => {
  h.refund.mockReset().mockResolvedValue({})
  h.request.mockReset().mockResolvedValue({ id: 'rr-1' })
  h.find.mockReset().mockResolvedValue(null)
  h.online = true
  onDone.mockReset()
})
afterEach(cleanup)

describe('the payee', () => {
  it('with no payer entered, the sheet says the payer, never a blank', async () => {
    render(<RefundSheet payment={payment} schoolId="school-1" receiptNumber="R-1189" studentName="Aarav Sharma" payer="  " targets={ONE_BILL} proposes={false} money={money} onDone={onDone} onClose={vi.fn()} />)
    expect(screen.getByText(/from the payer$/)).toBeTruthy()
    fill('2000', 'Left the bus route')
    fireEvent.click(screen.getByRole('button', { name: 'Refund NPR 2,000…' }))
    expect(screen.getByRole('dialog', { name: 'Refund NPR 2,000 to the payer?' })).toBeTruthy()
  })
})

describe('refund, for the principal or an admin', () => {
  it('the button is danger words with the amount on a gray button', () => {
    open(false)
    fill('2000', 'Left the bus route')
    const go = screen.getByRole('button', { name: 'Refund NPR 2,000…' })
    expect(go.className).toContain('--state-danger-fg')
    expect(go.className).toContain('--background-tertiary')
  })

  it('confirms with two equal choices and the consequence, then refunds', async () => {
    open(false)
    fill('2000', 'Left the bus route')
    fireEvent.click(screen.getByRole('button', { name: 'Refund NPR 2,000…' }))
    const dialog = screen.getByRole('dialog', { name: 'Refund NPR 2,000 to Sarita Sharma?' })
    expect(within(dialog).getByText(/This can't be undone/)).toBeTruthy()
    const no = within(dialog).getByRole('button', { name: S.dontRefund })
    const yes = within(dialog).getByRole('button', { name: 'Refund NPR 2,000' })
    expect(no.className).toContain('flex-1')
    expect(yes.className).toContain('flex-1')
    const shape = (b: HTMLElement) => b.className.split(/\s+/).filter((c) => c && !c.startsWith('text-[rgb')).sort().join(' ')
    expect(shape(no)).toBe(shape(yes))
    expect(yes.className).toContain('--state-danger-fg')
    fireEvent.click(yes)
    await waitFor(() => expect(h.refund).toHaveBeenCalledTimes(1))
    expect(h.refund.mock.calls[0][0]).toMatchObject({ paymentId: 'pay-1189', data: { amount: 2000, reason: 'Left the bus route' } })
    expect(h.request).not.toHaveBeenCalled()
    expect(onDone).toHaveBeenCalledWith('Refund recorded. Receipt R-1189 now shows it.')
  })

  it('shows the bill the payment paid, and never promises the payer is told', () => {
    open(false)
    expect(screen.getByText(S.paidToward)).toBeTruthy()
    expect(screen.getByText('INV-2083-0533')).toBeTruthy()
    fill('2000', 'Left the bus route')
    fireEvent.click(screen.getByRole('button', { name: 'Refund NPR 2,000…' }))
    expect(screen.queryByText(/is told/)).toBeNull()
  })

  it('a payment for several bills is refunded in full only, and says so', () => {
    open(false, TWO_BILLS)
    expect(screen.getByText(S.wholeOnlyNote)).toBeTruthy()
    fill('2000', 'Left the bus route')
    expect((screen.getByRole('button', { name: 'Refund NPR 2,000…' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('This payment paid more than one bill, so it is refunded in full: NPR 6,300.')).toBeTruthy()
    fill('6300', 'Left the bus route')
    expect((screen.getByRole('button', { name: 'Refund NPR 6,300…' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it("never shows the server's own words", async () => {
    h.refund.mockRejectedValueOnce({ isAxiosError: true, response: { status: 500, data: { message: 'DynamoDB ConditionalCheckFailed on PAY#1189' } } })
    open(false)
    fill('2000', 'Left the bus route')
    fireEvent.click(screen.getByRole('button', { name: 'Refund NPR 2,000…' }))
    fireEvent.click(screen.getByRole('button', { name: 'Refund NPR 2,000' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(S.unsureRefund))
    expect(screen.queryByText(/DynamoDB/)).toBeNull()
  })

  it('after a lost answer, opened again, it says it is not sure, keeps what was sent and its key, so the refund posts once', async () => {
    h.refund.mockRejectedValueOnce(new Error('Network Error'))
    const first = open(false)
    fill('2000', 'Left the bus route')
    fireEvent.click(screen.getByRole('button', { name: 'Refund NPR 2,000…' }))
    fireEvent.click(screen.getByRole('button', { name: 'Refund NPR 2,000' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(S.unsureRefund))
    expect(screen.getByRole('alert').textContent).not.toMatch(/Nothing changed/)
    first.unmount()
    open(false)
    expect(screen.getByRole('alert').textContent).toBe(S.unsureRefund)
    fireEvent.click(screen.getByRole('button', { name: 'Refund NPR 2,000…' }))
    fireEvent.click(screen.getByRole('button', { name: 'Refund NPR 2,000' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    const keys = h.refund.mock.calls.map((c) => (c[0] as { data: { idempotencyKey: string } }).data.idempotencyKey)
    expect(keys).toHaveLength(2)
    expect(keys[1]).toBe(keys[0])
  })
})

describe('ask to refund, for an accountant', () => {
  it('asks for approval on the chosen bill, never refunding', async () => {
    open(true)
    expect(screen.getByRole('dialog', { name: S.askTitle })).toBeTruthy()
    fireEvent.click(screen.getByLabelText('INV-2083-0412'))
    fill('1400', 'Exam fee charged twice')
    fireEvent.click(screen.getByRole('button', { name: 'Ask the principal to approve NPR 1,400…' }))
    const dialog = screen.getByRole('dialog', { name: 'Ask the principal to approve a NPR 1,400 refund?' })
    expect(within(dialog).getByText(/Hand nothing over yet/)).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: S.goBack })).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: S.send }))
    await waitFor(() => expect(h.request).toHaveBeenCalledWith({ paymentId: 'pay-1189', invoiceId: 'inv-412', amount: 1400, reason: 'Exam fee charged twice' }))
    expect(h.refund).not.toHaveBeenCalled()
    expect(onDone).toHaveBeenCalledWith(S.sent)
  })

  it('never asks for more than the chosen bill took', () => {
    open(true)
    fireEvent.click(screen.getByLabelText('INV-2083-0412'))
    fill('3000', 'Too much')
    expect((screen.getByRole('button', { name: /Ask the principal to approve/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('More than this receipt can give back, NPR 2,000.')).toBeTruthy()
  })

  const ask = () => {
    fireEvent.click(screen.getByLabelText('INV-2083-0412'))
    fill('1400', 'Exam fee charged twice')
    fireEvent.click(screen.getByRole('button', { name: 'Ask the principal to approve NPR 1,400…' }))
    fireEvent.click(screen.getByRole('button', { name: S.send }))
  }

  it('names a refused request by its code, with what is left', async () => {
    h.request.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 400, data: { code: 'REFUND_REQUEST_EXCEEDS_REFUNDABLE', message: 'Only 900 of this payment can still be refunded', params: { refundable: 900 } } },
    })
    open(true)
    ask()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Only NPR 900 of this payment can still be asked back, counting refunds already made and requests still waiting.'))
  })

  it('a bill the payment did not pay is named plainly', async () => {
    h.request.mockRejectedValueOnce({ isAxiosError: true, response: { status: 400, data: { code: 'INVALID_REFUND_TARGET', message: 'Invoice inv-412 is not a target' } } })
    open(true)
    ask()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(en.paymentsList.refundRefused.invalidTarget))
  })

  it('a lost ask is remembered when the sheet is opened again: filled in, said, and checked before asking', async () => {
    h.request.mockRejectedValueOnce(new Error('Network Error'))
    const first = open(true)
    ask()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(S.unsureAsk))
    first.unmount()
    open(true)
    expect(screen.getByRole('alert').textContent).toBe(S.unsureAsk)
    h.find.mockResolvedValueOnce(null)
    fireEvent.click(screen.getByRole('button', { name: 'Ask the principal to approve NPR 1,400…' }))
    fireEvent.click(screen.getByRole('button', { name: S.send }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(S.sent))
    expect(h.find).toHaveBeenCalledWith('school-1', { paymentId: 'pay-1189', invoiceId: 'inv-412', amount: 1400, reason: 'Exam fee charged twice' })
    expect(h.request).toHaveBeenCalledTimes(2)
  })

  it('after a lost answer, asks again only if the request is not already waiting', async () => {
    h.request.mockRejectedValueOnce(new Error('Network Error'))
    open(true)
    ask()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(S.unsureAsk))
    expect(h.find).not.toHaveBeenCalled()
    h.find.mockResolvedValueOnce({ id: 'rr-1', status: 'pending_approval' })
    fireEvent.click(screen.getByRole('button', { name: 'Ask the principal to approve NPR 1,400…' }))
    fireEvent.click(screen.getByRole('button', { name: S.send }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(S.sent))
    expect(h.find).toHaveBeenCalledWith('school-1', { paymentId: 'pay-1189', invoiceId: 'inv-412', amount: 1400, reason: 'Exam fee charged twice' })
    expect(h.request).toHaveBeenCalledTimes(1)
  })
})

describe('offline', () => {
  it('says why and holds the button', () => {
    h.online = false
    open(false)
    fill('2000', 'Left the bus route')
    expect(screen.getByText(S.offline)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Refund NPR 2,000…' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('refundTargetsOf', () => {
  it('lists the invoices the payment paid, never a previous balance', async () => {
    const { refundTargetsOf } = await import('../refund-rules')
    const paid = {
      ...payment,
      targets: [
        { kind: 'invoice', invoiceId: 'inv-533', invoiceNumber: 'INV-2083-0533', studentId: 's', studentName: 'A', amount: 4300 },
        { kind: 'previous_balance', studentId: 's', studentName: 'A', asOf: '2026-04-01', amount: 2000 },
      ],
    } as unknown as Payment
    expect(refundTargetsOf(paid)).toEqual([{ invoiceId: 'inv-533', label: 'INV-2083-0533', amount: 4300 }])
  })

  it('names a single invoice from the payment when there are no targets', async () => {
    const { refundTargetsOf } = await import('../refund-rules')
    const older = { ...payment, invoiceId: 'inv-9', invoiceNumber: 'INV-9', applications: [] } as unknown as Payment
    expect(refundTargetsOf(older)).toEqual([{ invoiceId: 'inv-9', label: 'INV-9', amount: 6300 }])
  })
})

describe('refundableOf', () => {
  it('is the amount less completed refunds, never below zero', async () => {
    const { refundableOf } = await import('../refund-rules')
    const refunds = [
      { amount: 1000, status: 'completed' },
      { amount: 500, status: 'pending' },
    ]
    expect(refundableOf({ amount: 6300, refunds } as unknown as Payment)).toBe(5300)
    expect(refundableOf({ amount: 100, refunds: [{ amount: 300, status: 'completed' }] } as unknown as Payment)).toBe(0)
  })
})
