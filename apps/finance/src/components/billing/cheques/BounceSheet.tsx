/**
 * The bounce sheet (C-7): what the bank said, then exactly what changes, then
 * two equal plain buttons. A bounce reverses the receipt at once (the same
 * reversal as a void), so it is sent straight away, never held for Undo, and
 * the reason the bank gave is required (1 to 500 characters, as the API reads it).
 * Mount it with `key` set to the cheque's id so each cheque starts fresh.
 */
import { useId, useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, Drawer, cn, useIsPhone } from '@edforge/ui'
import type { WaitingCheque } from './cheque-view'
import { billsOf, chequeReference } from './cheque-view'
import { ChequeSlip } from './ChequeSlip'
import { firstName, type ChequeFormat } from './cheque-format'

const BOUNCE_REASONS = ['noFunds', 'signature', 'stopped', 'closed', 'other'] as const
type BounceReasonKey = (typeof BOUNCE_REASONS)[number]
const BOUNCE_REASON_MAX = 500

export interface BounceSheetProps {
  cheque: WaitingCheque | null
  fmt: ChequeFormat
  sending: boolean
  /** The server's refusal, already in plain words. */
  error?: string
  onCancel: () => void
  onConfirm: (reason: string) => void
}

export function BounceSheet({ cheque, fmt, sending, error, onCancel, onConfirm }: BounceSheetProps) {
  const { t } = useTranslation('payments')
  const isPhone = useIsPhone()
  const id = useId()
  const [choice, setChoice] = useState<BounceReasonKey>('noFunds')
  const [reason, setReason] = useState(() => t('chequesPage.bounce.reasons.noFunds'))
  const [tried, setTried] = useState(false)

  if (!cheque) return null
  const p = cheque.payment
  const student = firstName(p, t('chequesPage.slip.payee'))
  const amount = fmt.money(p.amount)
  const receipt = p.receiptNumber ?? ''
  const bills = billsOf(p)
  const trimmed = reason.trim()
  const invalid = trimmed.length === 0 || trimmed.length > BOUNCE_REASON_MAX
  const hintId = `${id}-hint`
  const errId = `${id}-err`

  const pick = (key: BounceReasonKey) => {
    setChoice(key)
    setReason(key === 'other' ? '' : t(`chequesPage.bounce.reasons.${key}`))
  }
  const submit = () => {
    setTried(true)
    if (invalid || sending) return
    onConfirm(trimmed)
  }

  return (
    <Drawer
      open
      onClose={onCancel}
      presentation="auto"
      sheetHeight="auto"
      size="md"
      closeDisabled={sending}
      closeLabel={t('chequesPage.bounce.close')}
      title={t('chequesPage.bounce.title', { student })}
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" className="w-full" onClick={onCancel} disabled={sending}>
            {t('chequesPage.bounce.cancel')}
          </Button>
          <Button variant="secondary" className="w-full text-state-danger-fg" onClick={submit} disabled={sending}>
            {sending ? t('chequesPage.bounce.sending') : t('chequesPage.bounce.confirm')}
          </Button>
        </div>
      }
    >
      {isPhone ? (
        <div className="mb-4 flex items-center gap-3" data-clarity-mask="true">
          <Avatar size="sm" name={p.studentName} personId={p.studentId ?? undefined} personKind="student" />
          <span className="min-w-0">
            <b className="block text-sm font-semibold">{[amount, chequeReference(p)].filter(Boolean).join(' · ')}</b>
            <small className="block text-xs text-secondary">
              {[p.payerName ? t('chequesPage.fromLine', { payer: p.payerName, student }) : p.studentName, receipt].filter(Boolean).join(' · ')}
            </small>
          </span>
        </div>
      ) : (
        <ChequeSlip className="mb-4 mt-1" size="sm" amount={amount} amountValue={p.amount} currency={fmt.currency ?? p.currency} reference={chequeReference(p)} payer={p.payerName} numberFormat={fmt.numberFormat} />
      )}

      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-2 p-0 text-xs font-semibold leading-4 text-secondary">{t('chequesPage.bounce.said')}</legend>
        <div className="mb-2.5 flex flex-wrap gap-2">
          {BOUNCE_REASONS.map((key) => (
            <label key={key} className="cursor-pointer">
              <input type="radio" name={`${id}-reason`} className="peer sr-only" checked={choice === key} onChange={() => pick(key)} disabled={sending} />
              <span className="inline-flex min-h-8 items-center rounded-full border border-primary px-3 text-sm peer-checked:border-tint peer-checked:bg-tint-soft peer-checked:text-tint-ink peer-focus-visible:ring-2 peer-focus-visible:ring-[rgb(var(--focus-ring,var(--tint)))] phone:min-h-11">
                {t(`chequesPage.bounce.reasons.${key}`)}
              </span>
            </label>
          ))}
        </div>
        <label htmlFor={`${id}-text`} className="sr-only">{t('chequesPage.bounce.reasonLabel')}</label>
        <input
          id={`${id}-text`}
          value={reason}
          maxLength={BOUNCE_REASON_MAX}
          onChange={(e) => setReason(e.target.value)}
          disabled={sending}
          aria-invalid={tried && invalid ? true : undefined}
          aria-describedby={cn(hintId, tried && invalid && `${id}-need`)}
          className="h-10 w-full rounded-lg border border-primary bg-background-secondary px-3 text-sm text-primary phone:h-11 phone:text-base"
        />
        {tried && invalid && (
          <p id={`${id}-need`} className="mt-1.5 text-xs leading-4 text-state-danger-fg">{t('chequesPage.bounce.reasonNeeded')}</p>
        )}
        <p id={hintId} className="mt-1.5 text-xs leading-4 text-secondary">{t('chequesPage.bounce.reasonHint', { receipt })}</p>
      </fieldset>

      <h3 className="mb-2 mt-5 text-xs font-semibold leading-4 text-secondary">{t('chequesPage.bounce.changes')}</h3>
      <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-base leading-6">
        <li>
          <b className="font-semibold">{t('chequesPage.bounce.reversed', { receipt })}</b> {t('chequesPage.bounce.reversedSub')}
        </li>
        <li>
          <b className="font-semibold">{t('chequesPage.bounce.owes', { student, amount })}</b>
          {bills.length > 0 && <> {t('chequesPage.bounce.billsOpen', { count: bills.length, bills: bills.join(', ') })}</>}
        </li>
        <li>
          <b className="font-semibold">{p.payerName ? t('chequesPage.bounce.sees', { payer: p.payerName, amount }) : t('chequesPage.bounce.seesFamily', { amount })}</b> {t('chequesPage.bounce.seesSub')}
        </li>
      </ol>
      <p className="mt-3 text-xs leading-4 text-secondary">{t('chequesPage.bounce.final')}</p>
      {error && (
        <p id={errId} role="alert" className="mt-3 rounded-lg bg-state-danger-bg px-3 py-2 text-sm text-state-danger-fg">
          {error}
        </p>
      )}
    </Drawer>
  )
}
