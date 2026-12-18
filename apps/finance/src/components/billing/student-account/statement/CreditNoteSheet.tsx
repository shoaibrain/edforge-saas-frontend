/**
 * Lower what a family owes, with a reason that stays on record (review screen
 * "Issue a credit note"): a sheet over the account on a phone, a dialog
 * beside it wider. It names the invoice it lowers, why, and how much, shows
 * the balance before and after, and the confirm repeats the amount (C-7).
 *
 * Two people (Shoaib, 17 Dec): an accountant proposes and the principal or an
 * admin approves. The API has no credit-note proposal yet (shared-types
 * 0.127.0: no credit-note request routes, and GET /finance/schools/{id}/approvals
 * lists only `refund` and `agreement`), so this sheet is opened only by the
 * principal or an admin, who issue directly (POST credit-notes, then apply it
 * to the invoice). The accountant's "Propose a credit note" waits for that API.
 */
import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Field, Input, Modal, cn, useOnlineStatus } from '@edforge/ui'
import type { CreateCreditNoteDto } from '@edforge/types'
import { useApplyCreditNote, useCreateCreditNote } from '@edforge/finance-services'
import { parseAmountInput, roundMoney, sanitizeAmountInput } from '../../../../utils/amount'
import { creditNoteRefusal } from '../../credit-notes/credit-note-view'

export interface CreditNoteBill {
  invoiceId: string
  invoiceNumber: string
  /** The bill's period and fees, as the account lists it. */
  label: string
  amountDue: number
}

export type CreditReason = 'sibling' | 'scholarship' | 'error' | 'other'
export const CREDIT_REASONS: readonly CreditReason[] = ['sibling', 'scholarship', 'error', 'other']

/**
 * The server creates three kinds (creditNoteCreateTypeEnum). A scholarship is
 * its own kind; a sibling discount, a fee charged in error and anything else
 * take an amount off what was billed, which the server calls a fee waiver.
 */
export function creditTypeOf(reason: CreditReason): 'scholarship' | 'fee_waiver' {
  return reason === 'scholarship' ? 'scholarship' : 'fee_waiver'
}

export interface CreditNoteSheetProps {
  schoolId: string
  studentId: string
  studentName: string
  /** What the account owes now. */
  balance: number
  bills: readonly CreditNoteBill[]
  currency?: CreateCreditNoteDto['currency']
  today: string
  money: (n: number) => string
  onDone: (message: string) => void
  onClose: () => void
}

const PILL = 'inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const PILL_OFF = 'bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]'
const PILL_ON = 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'
const KV = 'flex justify-between gap-3 border-t border-[rgb(var(--separator))] py-2.5 text-sm'

export function CreditNoteSheet({ schoolId, studentId, studentName, balance, bills, currency, today, money, onDone, onClose }: CreditNoteSheetProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountStatement.credit.${key}`, o)
  const online = useOnlineStatus()
  const create = useCreateCreditNote(schoolId)
  const apply = useApplyCreditNote(schoolId)
  const pending = create.isPending || apply.isPending

  const [invoiceId, setInvoiceId] = useState(bills[bills.length - 1]?.invoiceId ?? '')
  const [reason, setReason] = useState<CreditReason>('sibling')
  const [note, setNote] = useState('')
  const [amount, setAmount] = useState('')
  const [step, setStep] = useState<'form' | 'confirm'>('form')
  const [error, setError] = useState<string | null>(null)
  // A note the server made whose apply did not answer: a retry applies it, never makes a second.
  const [made, setMade] = useState<{ id: string; signature: string } | null>(null)

  const bill = bills.find((b) => b.invoiceId === invoiceId)
  const value = parseAmountInput(amount)
  const after = roundMoney(balance - value)
  const tooMuch = !!bill && value > bill.amountDue
  const blocker = !bill
    ? k('noBill')
    : !amount.trim() || value <= 0
      ? k('needAmount')
      : tooMuch
        ? null
        : reason === 'other' && !note.trim()
          ? k('needNote')
          : null
  const sum = money(value || 0)
  // The school's currency as it prefixes an amount, set before the figure in the field.
  const unit = money(0).replace(/[\d\u0966-\u096F.,\s−-]+/gu, '').trim()
  const why = reason === 'other' ? note.trim() : k(`reason.${reason}`)

  const send = async () => {
    if (!bill || blocker || tooMuch || pending || !online) return
    setError(null)
    const signature = JSON.stringify([bill.invoiceId, value, reason, why])
    let noteId = made?.signature === signature ? made.id : null
    try {
      if (!noteId) {
        const created = await create.mutateAsync({
          studentId,
          amount: value,
          ...(currency && { currency }),
          type: creditTypeOf(reason),
          description: `${why} · ${bill.invoiceNumber}`,
          effectiveDate: today,
        })
        noteId = created.id
        setMade({ id: created.id, signature })
      }
      await apply.mutateAsync({ creditNoteId: noteId, invoiceId: bill.invoiceId, amount: value })
      setMade(null)
      onDone(k('done', { amount: sum, name: studentName }))
    } catch (err) {
      setStep('form')
      const refusal = creditNoteRefusal(err, t)
      // Server words never reach the screen: a known code gets its sentence, anything else a plain one.
      setError(refusal ?? (noteId ? k('notApplied', { number: bill.invoiceNumber }) : k('failed')))
    }
  }

  const title = step === 'confirm' ? k('confirmTitle', { amount: sum, name: studentName.split(' ')[0] }) : k('title')

  return (
    <Modal open presentation="auto" size="md" onClose={() => !pending && onClose()} closeDisabled={pending} title={title}>
      {step === 'form' ? (
        <div className="flex flex-col gap-3.5">
          {!online && (
            <p role="status" className="m-0 rounded-xl bg-[rgb(var(--background-tertiary))] px-3 py-2 text-sm text-[rgb(var(--text-secondary))]">
              <b className="text-[rgb(var(--text-primary))]">{k('offlineLead')}</b> {k('offline')}
            </p>
          )}
          <Field controlId="credit-against" label={k('against')} optionalText={null}>
            <select
              id="credit-against"
              value={invoiceId}
              onChange={(e) => setInvoiceId(e.target.value)}
              className="h-11 w-full rounded-xl border-0 bg-[rgb(var(--background-tertiary))] px-3 text-base text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--tint))]"
            >
              {bills.map((b) => (
                <option key={b.invoiceId} value={b.invoiceId}>
                  {[b.invoiceNumber, b.label, money(b.amountDue)].filter(Boolean).join(' · ')}
                </option>
              ))}
            </select>
          </Field>
          <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
            <legend className="mb-1.5 text-[13px] font-medium text-[rgb(var(--text-secondary))]">{k('why')}</legend>
            <div className="flex flex-wrap gap-1.5">
              {CREDIT_REASONS.map((r) => (
                <button key={r} type="button" aria-pressed={reason === r} className={cn(PILL, reason === r ? PILL_ON : PILL_OFF)} onClick={() => setReason(r)}>
                  {k(`reason.${r}`)}
                </button>
              ))}
            </div>
            {reason === 'other' ? (
              <Input aria-label={k('noteLabel')} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={k('notePlaceholder')} />
            ) : (
              <p className="m-0 text-[13px] text-[rgb(var(--text-secondary))]">{k(`hint.${reason}`)}</p>
            )}
          </fieldset>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="credit-amount" className="text-[13px] font-medium text-[rgb(var(--text-secondary))]">
              {k('amount')}
            </label>
            <span className="flex min-h-11 items-center gap-2 rounded-xl bg-[rgb(var(--background-tertiary))] px-3 text-lg font-semibold focus-within:ring-2 focus-within:ring-[rgb(var(--tint))]">
              {unit && <span className="text-base font-medium text-[rgb(var(--text-secondary))]">{unit}</span>}
              <input
                id="credit-amount"
                inputMode="decimal"
                value={amount}
                aria-invalid={tooMuch || undefined}
                aria-describedby="credit-amount-note"
                onChange={(e) => setAmount(sanitizeAmountInput(e.target.value, amount))}
                className="min-w-0 flex-1 border-0 bg-transparent tabular-nums text-[rgb(var(--text-primary))] outline-none"
              />
            </span>
            {bill && (
              <p id="credit-amount-note" className={cn('m-0 text-[13px]', tooMuch ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]')}>
                {tooMuch ? k('tooMuch', { amount: money(bill.amountDue) }) : k('upTo', { amount: money(bill.amountDue), number: bill.invoiceNumber })}
              </p>
            )}
          </div>
          <div>
            <div className={KV}>
              <span className="text-[rgb(var(--text-secondary))]">{k('balanceNow')}</span>
              <span className="tabular-nums">{money(balance)}</span>
            </div>
            <div className={KV}>
              <span className="text-[rgb(var(--text-secondary))]">{k('after')}</span>
              <b className="tabular-nums">{money(after)}</b>
            </div>
          </div>
          {error && (
            <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
              {error}
            </p>
          )}
          <Button variant="secondary" className="w-full" disabled={!!blocker || tooMuch || !online || pending} onClick={() => setStep('confirm')}>
            {k('button', { amount: sum })}
          </Button>
          {blocker && blocker !== k('needAmount') && <p className="m-0 -mt-2 text-xs text-[rgb(var(--text-tertiary))]">{blocker}</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="m-0 text-[rgb(var(--text-secondary))]">{k('confirmBody', { number: bill?.invoiceNumber ?? '', left: money(roundMoney((bill?.amountDue ?? 0) - value)), after: money(after) })}</p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" disabled={pending} onClick={() => setStep('form')}>
              {k('goBack')}
            </Button>
            <Button variant="secondary" className="flex-1" disabled={pending || !online} onClick={() => void send()}>
              {pending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
              {k('issue')}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
