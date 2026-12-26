/** A refund that waits for the principal, on the receipt it belongs to. */
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Check } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, ConfirmSheet, Input } from '@edforge/ui'

export interface RefundWaitingProps {
  title: string
  what: ReactNode
  note: string
  /** Desktop draws the buttons in the card; a phone and an iPad carry them in the dock. */
  approveLabel?: string
  onApprove?: () => void
  onDecline?: () => void
  onWithdraw?: () => void
  busy?: boolean
}

export function RefundWaiting({ title, what, note, approveLabel, onApprove, onDecline, onWithdraw, busy }: RefundWaitingProps) {
  const { t } = useTranslation('payments')
  return (
    <section aria-label={title} className="rcp-card">
      <h3>{title}</h3>
      <p>{what}</p>
      <div className="rcp-sub">{note}</div>
      {(onApprove || onWithdraw) && (
        <div className="mt-3 flex gap-2 touch:hidden">
          {onApprove && (
            <Button onClick={onApprove} disabled={busy}>
              <Check aria-hidden="true" className="h-4 w-4" />
              {approveLabel}
            </Button>
          )}
          {onDecline && (
            <Button variant="ghost" onClick={onDecline} disabled={busy}>
              {t('receiptPage.decline')}
            </Button>
          )}
          {onWithdraw && (
            <Button variant="ghost" onClick={onWithdraw} disabled={busy} className="-ml-4">
              {t('receiptPage.withdraw')}
            </Button>
          )}
        </div>
      )}
      {onWithdraw && (
        <Button variant="ghost" onClick={onWithdraw} disabled={busy} className="-ml-4 mt-3 hidden touch:inline-flex">
          {t('receiptPage.withdraw')}
        </Button>
      )}
    </section>
  )
}

/** A decline carries a note for the person who asked; it can't be sent without one. */
export function DeclineSheet({ open, title, asker, busy, offline, onConfirm, onCancel }: { open: boolean; title: string; asker: string; busy: boolean; offline?: string; onConfirm: (reason: string) => void; onCancel: () => void }) {
  const { t } = useTranslation('payments')
  const [reason, setReason] = useState('')
  const [shown, setShown] = useState(open)
  if (open !== shown) {
    setShown(open)
    setReason('')
    toast.dismiss()
  }
  return (
    <ConfirmSheet
      open={open}
      presentation="alert"
      title={title}
      body={
        <div className="flex flex-col gap-2">
          <Input aria-label={t('receiptPage.declineWhy', { name: asker })} placeholder={t('receiptPage.declineWhy', { name: asker })} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} disabled={busy} />
          <p className="m-0 text-xs text-text-secondary">{offline ?? t('receiptPage.declineHint', { name: asker })}</p>
        </div>
      }
      confirmLabel={t('receiptPage.declineConfirm')}
      cancelLabel={t('actions.cancel')}
      tone="primary"
      busy={busy}
      confirmDisabled={!!offline || reason.trim().length === 0}
      onConfirm={() => onConfirm(reason.trim())}
      onCancel={onCancel}
    />
  )
}
