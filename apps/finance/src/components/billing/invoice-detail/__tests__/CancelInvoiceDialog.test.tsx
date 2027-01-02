/**
 * FIN-2.23 / D-2: an invoice that still holds payments cannot be cancelled
 * from the dialog. It names the amount, links to the payments, and the cancel
 * button stays disabled.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import type { Payment } from '@edforge/types'
import { CancelInvoiceDialog } from '../CancelInvoiceDialog'
import { paymentsHeldOn } from '../invoice-detail-utils'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.amount ? `${k}|${o.amount}` : k),
  }),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params }: { children: React.ReactNode; to: string; params?: Record<string, string> }) => (
    <a href={Object.entries(params ?? {}).reduce((href, [k, v]) => href.replace(`$${k}`, v), to)}>{children}</a>
  ),
}))

const format = (n: number) => `Rs ${n}`

function renderDialog(over: Partial<React.ComponentProps<typeof CancelInvoiceDialog>> = {}) {
  const onConfirm = vi.fn()
  render(
    <CancelInvoiceDialog
      invoiceNumber="INV-1"
      invoiceId="inv-1"
      amountPaid={0}
      student="Amelia Adams"
      amount="Rs 400"
      format={format}
      isPending={false}
      onConfirm={onConfirm}
      onClose={vi.fn()}
      {...over}
    />,
  )
  return { onConfirm }
}

const cancelButton = () => screen.getByRole('button', { name: 'invoices.voidConfirm' })

afterEach(cleanup)

describe('CancelInvoiceDialog', () => {
  it('cancels an unpaid invoice once a reason is given', () => {
    const { onConfirm } = renderDialog()
    expect(cancelButton()).toBeDisabled()
    fireEvent.change(screen.getByPlaceholderText('invoices.voidReasonPlaceholder'), { target: { value: '  Billed twice ' } })
    fireEvent.click(cancelButton())
    expect(onConfirm).toHaveBeenCalledWith('Billed twice')
  })

  it('refuses a reason longer than 500 characters (FIN-5.1)', () => {
    const { onConfirm } = renderDialog()
    const box = screen.getByPlaceholderText('invoices.voidReasonPlaceholder')
    fireEvent.change(box, { target: { value: 'x'.repeat(501) } })
    expect(box).toHaveAttribute('aria-invalid', 'true')
    expect(cancelButton()).toBeDisabled()
    fireEvent.change(box, { target: { value: 'x'.repeat(500) } })
    expect(box).not.toHaveAttribute('aria-invalid')
    fireEvent.click(cancelButton())
    expect(onConfirm).toHaveBeenCalledWith('x'.repeat(500))
  })

  it('an overdue invoice, for someone who is not an approver, says who can cancel it and stays disabled', () => {
    const { onConfirm } = renderDialog({ approverOnly: true })
    expect(screen.getByRole('alert')).toHaveTextContent('financeErrors.approverRequiredFor.cancel_overdue')
    fireEvent.change(screen.getByPlaceholderText('invoices.voidReasonPlaceholder'), { target: { value: 'Duplicate' } })
    expect(cancelButton()).toBeDisabled()
    fireEvent.click(cancelButton())
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('refuses to cancel an invoice that holds payments, and links to each payment', () => {
    const { onConfirm } = renderDialog({
      amountPaid: 400,
      heldPayments: [
        { id: 'pay-1', receiptNumber: 'RCP-1', applied: 300 },
        { id: 'pay-2', receiptNumber: null, applied: 100 },
      ],
    })

    expect(screen.getByRole('alert')).toHaveTextContent('invoices.cancelHeldPayments|Rs 400')
    expect(screen.getByRole('link', { name: 'RCP-1' })).toHaveAttribute('href', '/payments/pay-1/receipt')
    expect(screen.getByRole('link', { name: 'invoices.cancelHeldPaymentNoReceipt' })).toHaveAttribute('href', '/payments/pay-2/receipt')
    expect(screen.queryByPlaceholderText('invoices.voidReasonPlaceholder')).not.toBeInTheDocument()
    expect(cancelButton()).toBeDisabled()
    fireEvent.click(cancelButton())
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('points to the invoice when the payments are not loaded (the invoice list)', () => {
    renderDialog({ amountPaid: 250 })
    expect(screen.getByRole('link', { name: 'invoices.cancelHeldPaymentsOpen' })).toHaveAttribute('href', '/invoices/inv-1')
    expect(cancelButton()).toBeDisabled()
  })
})

describe('a void that did not save', () => {
  it('stays open with the reason and offers another try', () => {
    const { onConfirm } = renderDialog({ failed: { why: '' } })
    expect(screen.getByRole('alert')).toHaveTextContent('invoices.voidNotSaved invoices.voidNotSavedDetail')
    fireEvent.change(screen.getByPlaceholderText('invoices.voidReasonPlaceholder'), { target: { value: 'Duplicate' } })
    fireEvent.click(screen.getByRole('button', { name: 'invoices.voidRetry' }))
    expect(onConfirm).toHaveBeenCalledWith('Duplicate')
  })

  it('does not say nothing changed when no answer says either way', () => {
    renderDialog({ failed: { unsure: true } })
    expect(screen.getByRole('alert')).toHaveTextContent('invoices.voidUnsure invoices.unsureDetail')
  })

  it('calls a draft cancelled, never voided', () => {
    renderDialog({ draft: true })
    expect(screen.getByRole('button', { name: 'invoices.cancelDraft' })).toBeInTheDocument()
  })
})

describe('paymentsHeldOn', () => {
  const payment = (over: Partial<Payment>): Payment =>
    ({ id: 'p', amount: 500, status: 'completed', receiptNumber: 'R', ...over }) as Payment

  it('keeps completed and partly refunded payments, at the amount applied to this invoice', () => {
    const held = paymentsHeldOn(
      [
        payment({ id: 'a' }),
        payment({ id: 'b', status: 'partially_refunded' }),
        payment({ id: 'c', status: 'cancelled' }),
        payment({ id: 'd', status: 'refunded' }),
        payment({
          id: 'e',
          amount: 900,
          applications: [
            { targetType: 'invoice', invoiceId: 'inv-1', amount: 200 },
            { targetType: 'invoice', invoiceId: 'inv-2', amount: 700 },
          ],
        } as Partial<Payment>),
        payment({ id: 'f', applications: [{ targetType: 'invoice', invoiceId: 'inv-2', amount: 500 }] } as Partial<Payment>),
      ],
      'inv-1',
    )
    expect(held.map((p) => [p.id, p.applied])).toEqual([
      ['a', 500],
      ['b', 500],
      ['e', 200],
    ])
  })

  it('lists what each payment still holds: applied less its completed refunds', () => {
    const held = paymentsHeldOn(
      [
        payment({ id: 'a', amount: 1500, status: 'partially_refunded', refunds: [{ amount: 500, status: 'completed' }, { amount: 200, status: 'pending' }] } as Partial<Payment>),
        payment({ id: 'b', amount: 1000, status: 'completed', refunds: [] } as Partial<Payment>),
      ],
      'inv-1',
    )
    expect(held.map((p) => [p.id, p.applied])).toEqual([['a', 1000], ['b', 1000]])
  })
})

