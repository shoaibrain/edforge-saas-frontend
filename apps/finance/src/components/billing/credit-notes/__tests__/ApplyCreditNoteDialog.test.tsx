/**
 * Apply a credit note from an invoice (#630), mocked at the API boundary:
 * the student's notes come from the school list filtered in the browser,
 * only notes that apply today are offered, the pick is required, the amount
 * starts empty with a button for the most that can go on, and every
 * documented refusal reads in plain words.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useApplyCreditNote } from '@edforge/finance-services'
import { note } from './credit-note-fixture'

const h = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn() }))
vi.mock('@edforge/api-client', () => ({
  apiGet: (...a: unknown[]) => h.apiGet(...a),
  apiPost: (...a: unknown[]) => h.apiPost(...a),
  apiDelete: vi.fn(),
  apiPatch: vi.fn(),
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

import { ApplyCreditNoteDialog } from '../ApplyCreditNoteDialog'
import { chargeAdjustmentsEnabled, resetChargeAdjustmentsForTests } from '../../../../lib/charge-adjustments'

const INVOICE = { id: 'inv-1', invoiceNumber: 'INV-0001', studentId: 'st-1', amountDue: 2500, currency: 'NPR' }
const NOTES = [
  note({ id: 'cn-1', remainingAmount: 4000 }),
  note({ id: 'cn-late', effectiveDate: '2026-12-15' }),
  note({ id: 'cn-other', studentId: 'st-2' }),
]

function Harness({ onDone = vi.fn() }: { onDone?: () => void }) {
  const apply = useApplyCreditNote('school-1')
  return (
    <ApplyCreditNoteDialog
      schoolId="school-1"
      target={{ from: 'invoice', invoice: INVOICE }}
      today="2026-11-24"
      dates={{ calendar: 'gregorian', dateFormat: 'YYYY-MM-DD', language: 'en' }}
      money={(n) => `Rs ${n}`}
      isPending={apply.isPending}
      onConfirm={async (request) => {
        await apply.mutateAsync(request)
        onDone()
      }}
      onClose={vi.fn()}
    />
  )
}

const renderDialog = (onDone?: () => void) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <Harness onDone={onDone} />
    </QueryClientProvider>,
  )
const envelope = (status: number, code: string) => ({
  response: { status, data: { statusCode: status, errorCode: status === 404 ? 'NOT_FOUND' : status === 409 ? 'CONFLICT' : 'BAD_REQUEST', code, message: 'raw server text', timestamp: '2026-11-24T00:00:00Z', path: '/x' } },
})
const submit = () => screen.getByRole('button', { name: 'creditNotes.apply.submit' }) as HTMLButtonElement
const amountInput = () => document.getElementById('apply-credit-amount') as HTMLInputElement
const useFull = async () => fireEvent.click(await screen.findByRole('button', { name: 'creditNotes.apply.useFull {"amount":"Rs 2500"}' }))

beforeEach(() => {
  h.apiGet.mockReset().mockResolvedValue({ items: NOTES, hasMore: false })
  h.apiPost.mockReset()
  vi.stubEnv('PUBLIC_FINANCE_CHARGE_ADJUSTMENTS', 'true')
  resetChargeAdjustmentsForTests()
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('ApplyCreditNoteDialog from an invoice', () => {
  it('offers only the student’s notes that apply today; the amount starts empty and one click fills what the invoice owes', async () => {
    renderDialog()
    const group = await screen.findByRole('radiogroup')
    expect(within(group).getAllByRole('radio')).toHaveLength(1)
    expect(screen.getByText(/creditNotes.apply.others .*"count":1/)).toBeTruthy()
    expect(amountInput().value).toBe('')
    expect(amountInput().placeholder).toBe('2500')
    expect(submit().disabled).toBe(true)
    await useFull()
    expect(amountInput().value).toBe('2500')
    expect(submit().disabled).toBe(false)
    expect(h.apiGet).toHaveBeenCalledWith('/finance/schools/school-1/credit-notes', { limit: 100 })
  })

  it('what is typed is the amount, with nothing in front of it', async () => {
    renderDialog()
    await screen.findByRole('radiogroup')
    await userEvent.type(amountInput(), '100')
    expect(amountInput().value).toBe('100')
  })

  it('marks the pick required and says so on the field when Apply is pressed without one', async () => {
    h.apiGet.mockResolvedValue({ items: [...NOTES, note({ id: 'cn-2', remainingAmount: 1000 })], hasMore: false })
    renderDialog()
    const group = await screen.findByRole('radiogroup')
    expect(within(group).getAllByRole('radio')).toHaveLength(2)
    const label = screen.getByText('creditNotes.apply.pickNote', { selector: 'label' })
    expect(label.textContent).not.toMatch(/optional/)
    expect(submit().disabled).toBe(false)
    fireEvent.click(submit())
    expect((await screen.findByRole('alert')).textContent).toBe('creditNotes.apply.blocked.pickNote')
    expect(h.apiPost).not.toHaveBeenCalled()
    fireEvent.click(within(group).getAllByRole('radio')[0]!)
    expect(screen.queryByText('creditNotes.apply.blocked.pickNote')).toBeNull()
  })

  it('blocks an amount above what is left or owed', async () => {
    renderDialog()
    const amount = (await screen.findByLabelText(/creditNotes.apply.amount/)) as HTMLInputElement
    fireEvent.change(amount, { target: { value: '3000' } })
    expect(submit().disabled).toBe(true)
    expect(screen.getByText(/creditNotes.apply.blocked.due/)).toBeTruthy()
  })

  it('posts the note, invoice, amount and a key, then reports done', async () => {
    const done = vi.fn()
    h.apiPost.mockResolvedValue(note({ id: 'cn-1', remainingAmount: 1500 }))
    renderDialog(done)
    await useFull()
    fireEvent.click(submit())
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(h.apiPost).toHaveBeenCalledWith('/finance/schools/school-1/credit-notes/cn-1/apply', { invoiceId: 'inv-1', amount: 2500, idempotencyKey: expect.stringMatching(/^[0-9a-f-]{36}$/) })
  })

  it.each([
    [404, 'CHARGE_ADJUSTMENTS_DISABLED', 'financeErrors.chargeAdjustmentsDisabled'],
    [400, 'CREDIT_NOTE_NOT_ACTIVE', 'financeErrors.creditNoteNotActive'],
    [400, 'CREDIT_NOTE_BALANCE_EXCEEDED', 'financeErrors.creditNoteBalanceExceeded'],
    [400, 'CREDIT_NOTE_TYPE_NOT_APPLICABLE', 'financeErrors.creditNoteTypeNotApplicable'],
    [400, 'CREDIT_NOTE_NOT_EFFECTIVE', 'financeErrors.creditNoteNotEffective'],
    [400, 'CREDIT_NOTE_EXPIRED', 'financeErrors.creditNoteExpired'],
    [400, 'CREDIT_NOTE_STUDENT_MISMATCH', 'financeErrors.creditNoteStudentMismatch'],
    [400, 'CREDIT_NOTE_CURRENCY_MISMATCH', 'financeErrors.creditNoteCurrencyMismatch'],
    [400, 'ADJUSTMENT_EXCEEDS_AMOUNT_DUE', 'financeErrors.adjustmentExceedsAmountDue'],
    [400, 'INVOICE_NOT_ADJUSTABLE', 'financeErrors.invoiceNotAdjustable'],
    [409, 'IDEMPOTENCY_KEY_REUSED', 'financeErrors.idempotencyKeyReused'],
    [409, 'CONCURRENT_UPDATE', 'creditNotes.refused.concurrent'],
  ])('%s %s reads as %s', async (status, code, message) => {
    h.apiPost.mockRejectedValue(envelope(status, code))
    renderDialog()
    await useFull()
    fireEvent.click(submit())
    expect((await screen.findByRole('alert')).textContent).toBe(message)
  })

  it('withdraws applying for the session when the switch is off', async () => {
    h.apiPost.mockRejectedValue(envelope(404, 'CHARGE_ADJUSTMENTS_DISABLED'))
    renderDialog()
    await useFull()
    expect(chargeAdjustmentsEnabled()).toBe(true)
    fireEvent.click(submit())
    await screen.findByRole('alert')
    expect(chargeAdjustmentsEnabled()).toBe(false)
  })

  it('says so when the student has no note that applies today', async () => {
    h.apiGet.mockResolvedValue({ items: [note({ id: 'cn-late', effectiveDate: '2026-12-15' })], hasMore: false })
    renderDialog()
    expect(await screen.findByText('creditNotes.apply.noNotes')).toBeTruthy()
    expect(screen.queryByRole('radiogroup')).toBeNull()
  })
})
