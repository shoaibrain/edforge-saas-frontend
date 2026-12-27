/** Issuing can't be undone, so one issue says what it will do before it happens (language: ConfirmSheet). */
import { useTranslation } from '@edforge/i18n'
import { ConfirmSheet } from '@edforge/ui'

export function IssueConfirm({ invoice, format, busy, onConfirm, onCancel }: { invoice: { invoiceNumber: string; grandTotal?: number } | null; format: (amount: number) => string; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const { t } = useTranslation('payments')
  return (
    <ConfirmSheet
      open={!!invoice}
      presentation="alert"
      title={t('invoices.issueConfirm.title', { number: invoice?.invoiceNumber ?? '' })}
      body={t('invoices.issueConfirm.body', { amount: format(invoice?.grandTotal ?? 0) })}
      confirmLabel={t('invoices.issueConfirm.confirm')}
      cancelLabel={t('actions.cancel')}
      tone="primary"
      busy={busy}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
