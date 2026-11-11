/**
 * Shown when the receipt was opened straight after recording the payment.
 */

import { Link } from '@tanstack/react-router'
import { CheckCircle2, Plus, X } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'

interface ReceiptRecordedBannerProps {
  receiptNumber: string
  onDismiss: () => void
}

export function ReceiptRecordedBanner({ receiptNumber, onDismiss }: ReceiptRecordedBannerProps) {
  const { t } = useTranslation('payments')
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-[rgb(var(--state-success-border)/0.4)] bg-[rgb(var(--state-success-bg))] px-4 py-3 text-[rgb(var(--state-success-fg))] print:hidden"
    >
      <CheckCircle2 className="h-5 w-5 flex-none" />
      <p className="min-w-60 flex-1 text-sm">
        <span className="font-semibold">{t('receiptDetail.recorded.title')}</span>{' '}
        {t('receiptDetail.recorded.body', { receipt: receiptNumber })}
      </p>
      <Link
        to="/payments/record"
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[rgb(var(--state-success-border)/0.5)] bg-[rgb(var(--background-secondary))] px-3 text-sm font-medium text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]"
      >
        <Plus className="h-3.5 w-3.5" />
        {t('receiptDetail.recorded.recordAnother')}
      </Link>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t('receiptDetail.recorded.dismiss')}
        className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[rgb(var(--state-success-border)/0.15)]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
