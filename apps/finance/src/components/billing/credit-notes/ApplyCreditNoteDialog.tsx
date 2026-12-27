/**
 * Apply a credit note to an invoice of the same student: from a credit note
 * (pick one of the student's unpaid invoices) or from an invoice (pick one of
 * the student's notes that apply today). The pick is required: Apply without
 * one says so on the field. The amount starts empty, as in Adjust charge,
 * with a button that fills in the most that can go on: what is left on the
 * note, at most what the invoice still owes.
 * The caller posts it, so the idempotency key outlives this dialog.
 */
import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Field, Input, RadioGroup, useFocusTrap } from '@edforge/ui'
import { billingPeriodName, formatSchoolDate, type SchoolDateOptions } from '@edforge/date-utils'
import { isCode } from '@edforge/api-client/errors'
import { useStudentCreditNotes, useStudentPayables, type ApplyCreditNoteRequest } from '@edforge/finance-services'
import type { CreditNote, Invoice } from '@edforge/types'
import { amountInputValue, parseAmountInput, sanitizeAmountInput } from '../../../utils/amount'
import { extractApiMessage } from '../../../lib/api-validation-errors'
import { markChargeAdjustmentsDisabled } from '../../../lib/charge-adjustments'
import { applicableTo, creditNoteRefusal } from './credit-note-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export type ApplyInvoice = Pick<Invoice, 'id' | 'invoiceNumber' | 'studentId' | 'amountDue' | 'currency'> & Partial<Pick<Invoice, 'billingPeriod' | 'dueDate'>>

export type ApplyTarget = { from: 'note'; note: CreditNote } | { from: 'invoice'; invoice: ApplyInvoice }

export interface ApplyCreditNoteDialogProps {
  schoolId: string
  target: ApplyTarget
  today: string
  dates: SchoolDateOptions
  money: (n: number) => string
  isPending: boolean
  /** Posts the apply; rejects with the API error when the server refuses. */
  onConfirm: (request: ApplyCreditNoteRequest, invoiceNumber: string) => Promise<void>
  onClose: () => void
}

export function ApplyCreditNoteDialog({ schoolId, target, today, dates, money, isPending, onConfirm, onClose }: ApplyCreditNoteDialogProps) {
  const { t, i18n } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`creditNotes.apply.${key}`, vals(o))
  const fromNote = target.from === 'note'
  const payables = useStudentPayables(schoolId, fromNote ? target.note.studentId : null)
  const notes = useStudentCreditNotes(schoolId, fromNote ? null : target.invoice.studentId)
  const [picked, setPicked] = useState<string | null>(null)
  const [amountText, setAmountText] = useState('')
  const [tried, setTried] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box, true)
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !isPending) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isPending, onClose])

  const invoices = fromNote ? (payables.data?.openInvoices ?? []).filter((i) => i.currency === target.note.currency) : []
  const studentNotes = fromNote ? [] : (notes.data?.items ?? [])
  const usable = fromNote ? [] : applicableTo(studentNotes, target.invoice, today)
  const options = fromNote ? invoices.map((i) => i.id) : usable.map((n) => n.id)
  const pickedId = picked ?? (options.length === 1 ? options[0]! : null)
  const note = fromNote ? target.note : usable.find((n) => n.id === pickedId)
  const invoice: ApplyInvoice | undefined = fromNote ? invoices.find((i) => i.id === pickedId) : target.invoice
  const most = note && invoice ? Math.min(note.remainingAmount, invoice.amountDue) : 0
  const amount = parseAmountInput(amountText)
  const loading = fromNote ? payables.isLoading : notes.isLoading
  const failed = fromNote ? payables.isError : notes.isError
  const ready = !loading && !failed && options.length > 0

  const blocker = !note || !invoice
    ? null
    : amount <= 0
      ? k('blocked.amount')
      : amount > note.remainingAmount
        ? k('blocked.left', { amount: money(note.remainingAmount) })
        : amount > invoice.amountDue
          ? k('blocked.due', { amount: money(invoice.amountDue) })
          : null

  const pick = (id: string) => {
    setPicked(id)
    setError(null)
  }

  const submit = async () => {
    if (!note || !invoice) {
      setTried(true)
      return
    }
    if (blocker || isPending) return
    setError(null)
    try {
      await onConfirm({ creditNoteId: note.id, invoiceId: invoice.id, amount }, invoice.invoiceNumber)
    } catch (err) {
      if (isCode(err, 'CHARGE_ADJUSTMENTS_DISABLED')) markChargeAdjustmentsDisabled()
      setError(creditNoteRefusal(err, t) ?? extractApiMessage(err) ?? k('failed'))
    }
  }

  const day = (iso: string) => formatSchoolDate(iso, 'medium', dates)
  const subject = fromNote
    ? k('fromNote', { type: t(`creditNotes.types.${target.note.type}`), left: money(target.note.remainingAmount) })
    : k('fromInvoice', { invoice: target.invoice.invoiceNumber, due: money(target.invoice.amountDue) })

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgb(var(--background-overlay)/0.40)] p-4 sm:pt-24">
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="apply-credit-note-title" className="w-full max-w-lg space-y-4 rounded-xl bg-[rgb(var(--background-primary))] p-6 shadow-xl">
        <div>
          <h3 id="apply-credit-note-title" className="text-base font-semibold text-[rgb(var(--text-primary))]">{fromNote ? k('titleNote') : k('titleInvoice')}</h3>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{subject}</p>
        </div>

        {loading ? (
          <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{fromNote ? k('loadingInvoices') : k('loadingNotes')}</p>
        ) : failed ? (
          <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
            {fromNote ? k('failedInvoices') : k('failedNotes')}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void (fromNote ? payables.refetch() : notes.refetch())}>{k('retry')}</button>
          </p>
        ) : options.length === 0 ? (
          <p className="rounded-xl bg-[rgb(var(--background-secondary))] px-3 py-2.5 text-sm text-[rgb(var(--text-secondary))]">{fromNote ? k('noInvoices') : k('noNotes')}</p>
        ) : (
          <Field label={fromNote ? k('pickInvoice') : k('pickNote')} required error={tried && !pickedId ? (fromNote ? k('blocked.pickInvoice') : k('blocked.pickNote')) : undefined}>
            <RadioGroup
              variant="card"
              aria-label={fromNote ? k('pickInvoice') : k('pickNote')}
              value={pickedId ?? undefined}
              onChange={pick}
              options={
                fromNote
                  ? invoices.map((i) => ({
                      value: i.id,
                      label: [i.invoiceNumber, billingPeriodName(i, i18n.language)].filter(Boolean).join(' · '),
                      description: k('invoiceLine', { due: money(i.amountDue), date: day(i.dueDate) }),
                    }))
                  : usable.map((n) => ({
                      value: n.id,
                      label: `${t(`creditNotes.types.${n.type}`)} · ${k('left', { amount: money(n.remainingAmount) })}`,
                      description: [n.description, n.expiryDate ? t('creditNotes.table.until', { date: day(n.expiryDate) }) : ''].filter(Boolean).join(' · '),
                    }))
              }
            />
          </Field>
        )}

        {!fromNote && !loading && !failed && studentNotes.length > usable.length && (
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{k('others', { count: studentNotes.length - usable.length })}</p>
        )}
        {!fromNote && notes.data && !notes.data.complete && (
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('creditNotes.student.partial')}</p>
        )}

        {ready && (
          <Field
            controlId="apply-credit-amount"
            label={k('amount')}
            required
            helperText={
              note && invoice ? (
                <>
                  {k('amountHint', { amount: money(most) })}{' '}
                  <button type="button" className="font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={() => setAmountText(amountInputValue(most))}>
                    {k('useFull', { amount: money(most) })}
                  </button>
                </>
              ) : undefined
            }
          >
            <Input inputMode="decimal" value={amountText} placeholder={note && invoice ? amountInputValue(most) : undefined} onChange={(e) => setAmountText(sanitizeAmountInput(e.target.value, amountText))} />
          </Field>
        )}

        <p className="text-xs text-[rgb(var(--text-tertiary))]">{k('consequence')}</p>
        {error && <p role="alert" className="rounded-lg border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]">{error}</p>}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={isPending}>{k('cancel')}</Button>
          <Button onClick={() => void submit()} disabled={isPending || !ready || blocker !== null} aria-describedby={blocker && ready ? 'apply-credit-blocker' : undefined}>
            {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
            {k('submit')}
          </Button>
        </div>
        {blocker && ready && <p id="apply-credit-blocker" className="text-right text-xs text-[rgb(var(--text-tertiary))]">{blocker}</p>}
      </div>
    </div>
  )
}
