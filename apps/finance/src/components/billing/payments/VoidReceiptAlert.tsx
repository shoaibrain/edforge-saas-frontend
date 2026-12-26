/**
 * Void a receipt (#717 I3, decision D3): one centred alert on every size,
 * naming the money and each student it goes back on, with a required reason.
 * Voiding is chosen on purpose, so the button is not red.
 */
import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { ConfirmSheet, Input } from '@edforge/ui'
import type { Payment } from '@edforge/types'
import { paymentStudents } from '../../../lib/payment-targets'

export function VoidReceiptAlert({
  payment,
  receiptNumber,
  studentName,
  busy,
  ask,
  offline,
  format,
  onConfirm,
  onCancel,
}: {
  /** The payment to void; null keeps the alert closed. */
  payment: Payment | null
  receiptNumber?: string
  /** The receipt's student, for a payment that names nobody itself. */
  studentName?: string
  busy: boolean
  /** Who approves, when this sends a request instead of voiding. */
  ask?: string
  /** Why it can't be sent, when the connection went while this was open. */
  offline?: string
  format: (amount: number) => string
  onConfirm: (reason: string) => void
  onCancel: () => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`receiptDetail.phone.void.${key}`, o)
  const [reason, setReason] = useState('')
  const [shownFor, setShownFor] = useState<string | null>(null)
  if ((payment?.id ?? null) !== shownFor) {
    setShownFor(payment?.id ?? null)
    setReason('')
  }

  const names = payment ? paymentStudents(payment, t).names : []
  const who = names.length > 0 ? names : studentName ? [studentName] : []
  const amount = format(payment?.amount ?? 0)
  const body = who.length > 1 ? k('bodyMany', { amount, names: who.join(', ') }) : who.length === 1 ? k('body', { amount, name: who[0] }) : k('bodyNoName', { amount })
  const number = receiptNumber ?? payment?.receiptNumber ?? ''

  return (
    <ConfirmSheet
      open={!!payment}
      presentation="alert"
      title={ask ? t('receiptPage.askVoidTitle', { name: ask }) : number ? k('title', { number }) : k('titleNoNumber')}
      body={
        <div className="flex flex-col gap-3.5">
          <p className="m-0">{ask ? t('receiptPage.askVoidBody', { name: ask }) : body}</p>
          <Input
            aria-label={k('reason')}
            placeholder={k('reasonPlaceholder')}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            disabled={busy}
            required
          />
          {offline && <p role="status" className="m-0 text-xs text-text-secondary">{offline}</p>}
        </div>
      }
      confirmLabel={ask ? t('receiptPage.send', { name: ask }) : k('confirm')}
      cancelLabel={t('actions.cancel')}
      tone="primary"
      busy={busy}
      confirmDisabled={!!offline || reason.trim().length === 0}
      onConfirm={() => onConfirm(reason.trim())}
      onCancel={onCancel}
    />
  )
}
