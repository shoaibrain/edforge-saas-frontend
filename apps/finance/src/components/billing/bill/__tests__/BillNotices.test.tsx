/**
 * Bill students → a fee billed more than once: the notice names the copy
 * kept, offers to cancel only the extras that lose nothing (never one holding
 * a payment, nor one that also bills another fee), runs the shared cancel
 * loop with the reason, and reports each refused invoice.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { copyVerdicts, repeatedFees } from '../../../../lib/finance'

const h = vi.hoisted(() => ({ mutateAsync: vi.fn(), toastError: vi.fn(), toastSuccess: vi.fn() }))
vi.mock('sonner', () => ({ toast: { error: h.toastError, success: h.toastSuccess } }))
vi.mock('@edforge/finance-services', () => ({ useCancelInvoices: () => ({ mutateAsync: h.mutateAsync, isPending: false }) }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: ReactNode }) => <a href="#">{children}</a> }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

import { RepeatedFeeNotice } from '../BillNotices'

const adm = { feeStructureId: 'adm', description: 'Admission Fee', total: 5000 }
const inv = (id: string, issuedDate: string, o: Record<string, unknown> = {}) => ({
  id, invoiceNumber: `INV-${id}`, studentId: 'a', status: 'issued', billingPeriod: 'First Term 2083', issuedDate, amountPaid: 0, grandTotal: 5000, lineItems: [adm], ...o,
})
const repeats = repeatedFees(
  [
    inv('1', '2026-04-20'),
    inv('2', '2026-05-01'),
    inv('3', '2026-06-01', { amountPaid: 1000, status: 'partially_paid' }),
    inv('4', '2026-08-20', { billingPeriod: 'Second Term 2083', lineItems: [adm, { feeStructureId: 'tui', description: 'Tuition', total: 9000 }] }),
  ],
  new Set(['adm']),
)

beforeEach(() => {
  h.mutateAsync.mockReset()
  h.toastError.mockReset()
  h.toastSuccess.mockReset()
})
afterEach(cleanup)

describe('RepeatedFeeNotice', () => {
  it('keeps the paid copy, cancels only the extras that lose nothing, and reports a refusal by invoice', async () => {
    h.mutateAsync.mockResolvedValue({
      cancelled: ['1'],
      failed: [{ invoiceId: '2', error: { response: { status: 409, data: { statusCode: 409, errorCode: 'CONFLICT', code: 'INVOICE_HAS_PAYMENTS', message: 'raw' } } } }],
    })
    render(<RepeatedFeeNotice schoolId="s-1" repeat={repeats[0]!} verdicts={copyVerdicts(repeats, true)} who="Bina" canCancel money={(n) => `Rs ${n}`} />)

    expect(screen.getByText(/bill\.notice\.keptPaid \{"invoice":"INV-3"\}/)).toBeInTheDocument()
    expect(screen.getByText(/bill\.notice\.otherFees \{"count":1\}/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'bill.notice.cancelExtra {"count":2}' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['INV-1', 'INV-2'])
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Billed twice' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'bill.notice.cancelExtra {"count":2}' }))

    await waitFor(() => expect(h.toastSuccess).toHaveBeenCalledWith('bill.notice.cancelled {"count":1}'))
    expect(h.mutateAsync).toHaveBeenCalledWith({ invoiceIds: ['1', '2'], reason: 'Billed twice' })
    expect(h.toastError).toHaveBeenCalledWith('bill.notice.cancelFailed {"invoice":"INV-2","reason":"financeErrors.invoiceHasPayments"}')
  })
})
