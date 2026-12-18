/**
 * An invoice's head where the page draws one (review screen "An invoice", a
 * desktop or a tablet with a pointer): the number in the display face, the
 * billing period under it, and the state-aware actions —
 *   draft:                  Print · More (Cancel draft) · [Issue]
 *   issued/part paid/late:  Send reminder · Print · More (Adjust charge, Apply a credit note, Void invoice) · [Take <left>]
 *   paid/voided:            Print
 * Send reminder and Take go to the shell's bar instead where it carries them
 * (`inBar`). The state word lives once, beside the hero, never here.
 */

import { Check, Loader2, MinusCircle, Printer, Send, TicketPercent, Wallet, XCircle } from 'lucide-react'
import { Button } from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { useTranslation } from '@edforge/i18n'
import type { Invoice } from '@edforge/types'
import { useDownloadInvoicePdf } from '@edforge/finance-services'
import { ActionsMenu, type ActionsMenuItem } from '../../shared'
import { isPayable } from './invoice-detail-utils'

type T = (key: string, o?: Record<string, unknown>) => string

export interface InvoiceMenuHandlers {
  onCancel: () => void
  /** Present only when the user may lower this invoice's charge (FIN-5.9). */
  onAdjustCharge?: () => void
  /** Present only when the user may apply one of the student's credit notes to this invoice. */
  onApplyCreditNote?: () => void
}

/** What sits in More for this invoice's state; the phone lists the same rows. */
export function invoiceMenuItems(invoice: Invoice, h: InvoiceMenuHandlers, t: T): ActionsMenuItem[] {
  if (invoice.status === 'draft') {
    return [{ label: t('invoiceDetail.actions.cancelDraft'), icon: <XCircle className="h-4 w-4" />, danger: true, onClick: h.onCancel }]
  }
  if (!isPayable(invoice.status)) return []
  return [
    ...(h.onAdjustCharge ? [{ label: t('invoiceDetail.actions.adjustCharge'), icon: <MinusCircle className="h-4 w-4" />, onClick: h.onAdjustCharge }] : []),
    ...(h.onApplyCreditNote ? [{ label: t('invoiceDetail.actions.applyCreditNote'), icon: <TicketPercent className="h-4 w-4" />, onClick: h.onApplyCreditNote }] : []),
    { label: t('invoiceDetail.actions.voidInvoice'), icon: <XCircle className="h-4 w-4" />, danger: true, onClick: h.onCancel },
  ]
}

/** The kit's plain head button: tint ink, no fill (`ef-btn plain`). */
export const PLAIN_HEAD_BUTTON = 'text-[rgb(var(--tint-ink))] hover:text-[rgb(var(--tint-ink))]'

export interface InvoiceDetailHeaderProps extends InvoiceMenuHandlers {
  invoice: Invoice
  schoolId: string
  onIssue: () => void
  issuePending: boolean
  onRecordPayment: () => void
  onSendReminder: () => void
  /** "Take NPR 4,300": the filled action while money is left. */
  takeLabel?: string
  /** The shell's bar shows Send reminder and Take; the head leaves them out. */
  inBar?: boolean
}

export function InvoiceDetailHeader({
  invoice,
  schoolId,
  onIssue,
  issuePending,
  onCancel,
  onRecordPayment,
  onSendReminder,
  onAdjustCharge,
  onApplyCreditNote,
  takeLabel,
  inBar = false,
}: InvoiceDetailHeaderProps) {
  const { t } = useTranslation('payments')
  const downloadInvoice = useDownloadInvoicePdf()
  const payable = isPayable(invoice.status)
  const menuItems = invoiceMenuItems(invoice, { onCancel, onAdjustCharge, onApplyCreditNote }, t)
  const print = () =>
    schoolId && downloadInvoice.mutate({ schoolId, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber })

  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="m-0 title-1 tabular-nums text-[rgb(var(--text-primary))]">
          {invoice.invoiceNumber || (
            <>
              {t('invoiceDetail.invoice')} <UuidBadge value={invoice.id} />
            </>
          )}
        </h1>
        {(invoice.billingPeriod || invoice.academicYear) && (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{invoice.billingPeriod || invoice.academicYear}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {payable && !inBar && (
          <Button variant="ghost" className={PLAIN_HEAD_BUTTON} onClick={onSendReminder}>
            <Send className="h-4 w-4" aria-hidden="true" />
            {t('invoiceDetail.actions.sendReminder')}
          </Button>
        )}
        {/* The hook owns telemetry and the error toast; invoiceNumber names the file. */}
        <Button
          variant="ghost"
          className={PLAIN_HEAD_BUTTON}
          aria-label={t('pdf.downloadInvoice', { number: invoice.invoiceNumber })}
          disabled={!schoolId || downloadInvoice.isPending}
          onClick={print}
        >
          {downloadInvoice.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Printer className="h-4 w-4" aria-hidden="true" />}
          {t('invoiceDetail.actions.print')}
        </Button>
        <ActionsMenu tone="gray" items={menuItems} label={t('invoiceDetail.actions.moreActions')} />
        {invoice.status === 'draft' && (
          <Button onClick={onIssue} disabled={issuePending}>
            {issuePending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
            {t('invoiceDetail.actions.issueInvoice')}
          </Button>
        )}
        {payable && !inBar && (
          <Button onClick={onRecordPayment}>
            <Wallet className="h-4 w-4" aria-hidden="true" />
            {takeLabel ?? t('recordPayment.title')}
          </Button>
        )}
      </div>
    </div>
  )
}
