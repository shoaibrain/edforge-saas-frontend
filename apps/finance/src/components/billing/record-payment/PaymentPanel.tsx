/**
 * The payment being taken: amount received (which fills the rows), method,
 * reference, date, note, and the record button with the amount in words.
 * Stays in view beside the allocation table on wide screens.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Info,
  Landmark,
  Loader2,
  PenLine,
  Plus,
  Wallet,
} from 'lucide-react'
import { Button, DateInput, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { ApiValidationError } from '../../../lib/api-validation-errors'

export type ManualMethod = 'cash' | 'bank_transfer' | 'cheque'
export type PaymentStatusTone = 'ok' | 'part' | 'over' | 'empty'

export interface QuickFill {
  label: string
  amount: number
  onSelect: () => void
}

interface PaymentPanelProps {
  currency: string
  format: (amount: number) => string
  /** Label + value of the amount field. */
  amountLabel: string
  amountValue: string
  onAmountChange: (value: string) => void
  /** Shown beside the amount label, e.g. "owed NPR 46,800.00". */
  amountHint?: string
  quickFills?: QuickFill[]
  onClear?: () => void
  status?: { tone: PaymentStatusTone; text: string } | null
  method: ManualMethod
  onMethodChange: (method: ManualMethod) => void
  reference: string
  onReferenceChange: (value: string) => void
  /** A submit was refused for a missing reference: mark and focus the field. */
  referenceInvalid?: boolean
  maxReferenceLength: number
  paidDate: string
  /** Shown under the date when the paid date is not acceptable. */
  paidDateError?: string
  /** The school's today: the latest date the picker offers. */
  maxPaidDate?: string
  onPaidDateChange: (iso: string) => void
  calendarSystem: string
  notes: string
  onNotesChange: (value: string) => void
  maxNotesLength: number
  /** "3 items · Asha Thakur" */
  applyingTo?: string | null
  amountInWords?: string | null
  submitErrors: ApiValidationError[]
  submit: ReactNode
}

const METHODS: Array<{ value: ManualMethod; labelKey: string; icon: typeof Banknote }> = [
  { value: 'cash', labelKey: 'gateway.cash', icon: Banknote },
  { value: 'bank_transfer', labelKey: 'gateway.bankTransfer', icon: Landmark },
  { value: 'cheque', labelKey: 'gateway.cheque', icon: PenLine },
]

const STATUS_CLASS: Record<PaymentStatusTone, string> = {
  ok: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
  part: 'bg-[rgb(var(--state-warning-bg)/0.6)] text-[rgb(var(--state-warning-fg))]',
  over: 'bg-[rgb(var(--state-danger-bg)/0.5)] text-[rgb(var(--state-danger-fg))]',
  empty: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))]',
}

const FIELD =
  'w-full rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 py-2 text-sm text-[rgb(var(--text-primary))] focus:border-[rgb(var(--border-focus))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.25)]'

export function PaymentPanel(props: PaymentPanelProps) {
  const { t } = useTranslation('payments')
  const [noteOpen, setNoteOpen] = useState(props.notes.length > 0)
  const referenceRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (props.referenceInvalid) referenceRef.current?.focus()
  }, [props.referenceInvalid])
  const needsReference = props.method !== 'cash'
  const StatusIcon =
    props.status?.tone === 'ok' ? CheckCircle2 : props.status?.tone === 'over' ? AlertTriangle : Info

  return (
    <section
      aria-label={t('recordPayment.panel.title')}
      className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))]"
    >
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <Wallet className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
        <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('recordPayment.panel.title')}</h2>
      </div>

      <div className="space-y-5 p-4">
        <div>
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <label htmlFor="amount-received" className="text-sm font-medium text-[rgb(var(--text-secondary))]">
              {props.amountLabel}
            </label>
            {props.amountHint && (
              <span className="text-xs text-[rgb(var(--text-tertiary))]">{props.amountHint}</span>
            )}
          </div>
          <div className="flex h-14 items-center overflow-hidden rounded-xl border-[1.5px] border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] focus-within:border-[rgb(var(--border-focus))] focus-within:ring-[3px] focus-within:ring-[rgb(var(--border-focus)/0.18)]">
            <span className="pl-3.5 text-sm font-semibold text-[rgb(var(--text-tertiary))]">{props.currency}</span>
            <input
              id="amount-received"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={props.amountValue}
              onChange={(e) => props.onAmountChange(e.target.value)}
              placeholder="0.00"
              className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-2.5 py-0 text-2xl font-semibold tabular-nums text-[rgb(var(--text-primary))] focus:outline-none"
            />
          </div>
          {(props.quickFills?.length || props.onClear) && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {props.quickFills?.map((fill) => (
                <button
                  key={fill.label}
                  type="button"
                  onClick={fill.onSelect}
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 text-xs font-medium text-[rgb(var(--text-secondary))] transition-colors hover:border-[rgb(var(--border-focus))] hover:text-[rgb(var(--state-success-fg))]"
                >
                  {fill.label}
                  <span className="font-mono tabular-nums">· {props.format(fill.amount)}</span>
                </button>
              ))}
              {props.onClear && (
                <button
                  type="button"
                  onClick={props.onClear}
                  className="inline-flex h-8 items-center rounded-full border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 text-xs font-medium text-[rgb(var(--text-secondary))] transition-colors hover:border-[rgb(var(--border-focus))]"
                >
                  {t('recordPayment.panel.clear')}
                </button>
              )}
            </div>
          )}
        </div>

        {props.status && (
          <p role="status" className={cn('flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm leading-snug', STATUS_CLASS[props.status.tone])}>
            <StatusIcon className="mt-0.5 h-4 w-4 flex-none" />
            <span>{props.status.text}</span>
          </p>
        )}

        <div>
          <span id="payment-method-label" className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">
            {t('recordPayment.panel.method')}
          </span>
          <div role="radiogroup" aria-labelledby="payment-method-label" className="grid grid-cols-3 gap-2">
            {METHODS.map(({ value, labelKey, icon: Icon }) => {
              const selected = props.method === value
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => props.onMethodChange(value)}
                  className={cn(
                    'flex h-16 flex-col items-center justify-center gap-1.5 rounded-xl text-xs font-medium transition-colors',
                    selected
                      ? 'border-[1.5px] border-[rgb(var(--border-focus))] bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]'
                      : 'border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
                  )}
                >
                  <Icon className="h-5 w-5" strokeWidth={1.8} />
                  {t(labelKey)}
                </button>
              )
            })}
          </div>
          {needsReference && (
            <div className="mt-3">
              <label htmlFor="payment-reference" className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">
                {t(props.method === 'cheque' ? 'recordPayment.panel.referenceCheque' : 'recordPayment.panel.referenceBank')}{' '}
                <span className="text-[rgb(var(--state-danger-fg))]">*</span>
              </label>
              <input
                ref={referenceRef}
                id="payment-reference"
                type="text"
                value={props.reference}
                onChange={(e) => props.onReferenceChange(e.target.value)}
                maxLength={props.maxReferenceLength}
                aria-invalid={props.referenceInvalid || undefined}
                placeholder={t(
                  props.method === 'cheque'
                    ? 'recordPayment.chequeReferencePlaceholder'
                    : 'recordPayment.bankReferencePlaceholder',
                )}
                className={cn(FIELD, 'font-mono', props.referenceInvalid && 'border-[rgb(var(--state-danger-border))]')}
              />
            </div>
          )}
        </div>

        <DateInput
          label={t('recordPayment.panel.datePaid')}
          value={props.paidDate}
          onChange={props.onPaidDateChange}
          error={props.paidDateError}
          max={props.maxPaidDate}
          today={props.maxPaidDate}
          calendarSystem={props.calendarSystem}
        />

        {noteOpen ? (
          <div>
            <label htmlFor="payment-note" className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">
              {t('recordPayment.panel.note')}{' '}
              <span className="font-normal text-[rgb(var(--text-tertiary))]">{t('recordPayment.panel.noteHint')}</span>
            </label>
            <textarea
              id="payment-note"
              value={props.notes}
              onChange={(e) => props.onNotesChange(e.target.value)}
              rows={3}
              maxLength={props.maxNotesLength}
              placeholder={t('recordPayment.notesPlaceholder')}
              className={cn(FIELD, 'resize-none')}
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--state-success-fg))] hover:underline"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('recordPayment.panel.addNote')}
          </button>
        )}
      </div>

      <div className="space-y-2.5 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-tertiary))] px-4 pb-4 pt-3.5">
        {props.applyingTo && (
          <div className="flex justify-between gap-3 text-sm">
            <span className="text-[rgb(var(--text-tertiary))]">{t('recordPayment.panel.applyingTo')}</span>
            <span className="text-right font-medium text-[rgb(var(--text-primary))]">{props.applyingTo}</span>
          </div>
        )}
        {props.amountInWords && (
          <div className="flex justify-between gap-3 text-sm">
            <span className="flex-none text-[rgb(var(--text-tertiary))]">{t('recordPayment.panel.inWords')}</span>
            <span className="text-right font-medium text-[rgb(var(--text-primary))]">{props.amountInWords}</span>
          </div>
        )}
        {props.submitErrors.length > 0 && (
          <div className="rounded-lg border border-[rgb(var(--state-danger-border)/0.4)] bg-[rgb(var(--state-danger-bg)/0.10)] p-3">
            <div className="mb-1.5 flex items-center gap-2 text-sm font-medium text-[rgb(var(--state-danger-fg))]">
              <AlertTriangle className="h-4 w-4 flex-shrink-0" />
              {t('recordPayment.validationErrorsTitle')}
            </div>
            <ul className="list-disc space-y-1 pl-6 text-sm text-[rgb(var(--state-danger-fg))]">
              {props.submitErrors.map((error, i) => (
                <li key={`${error.path}-${i}`}>{error.message}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="pt-1">{props.submit}</div>
        <p className="text-center text-xs text-[rgb(var(--text-tertiary))]">{t('recordPayment.panel.footnote')}</p>
      </div>
    </section>
  )
}

/** The record button at the foot of the panel. */
export function RecordPaymentButton({
  label,
  disabled,
  pending,
  onClick,
}: {
  label: string
  disabled: boolean
  pending: boolean
  onClick: () => void
}) {
  return (
    <Button onClick={onClick} disabled={disabled || pending} className="h-12 w-full text-base font-semibold">
      {pending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Wallet className="mr-1.5 h-4 w-4" />}
      {label}
    </Button>
  )
}
