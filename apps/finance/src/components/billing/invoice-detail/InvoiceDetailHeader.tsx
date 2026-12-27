/**
 * Invoice-detail header: invoice number + its state word, student meta
 * row, and STATE-AWARE actions —
 *   draft:                     [Issue PRIMARY] [Invoice PDF] ⋯(Cancel draft)
 *   issued/partial/overdue:    [Send reminder] [Invoice PDF] [Record payment PRIMARY] ⋯(Adjust charge, Apply a credit note, Cancel invoice)
 *   paid/cancelled/written_off:[Invoice PDF]
 *
 * The PDF is never the primary action; `PdfAction` keeps it the same
 * secondary control in every state.
 */

import { Check, Loader2, MinusCircle, Send, TicketPercent, Wallet, XCircle } from 'lucide-react'
import { Avatar, Button, PdfAction } from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { useTranslation } from '@edforge/i18n'
import { billingPeriodName } from '@edforge/date-utils'
import type { Invoice } from '@edforge/types'
import { useDownloadInvoicePdf } from '@edforge/finance-services'
import { personPicture } from '@edforge/ui/avatar'
import { ActionsMenu, FinanceWordMark, type ActionsMenuItem } from '../../shared'
import { invoiceWord } from '../../../lib/finance-words'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { isPayable } from './invoice-detail-utils'

export interface InvoiceDetailHeaderProps {
  invoice: Invoice
  schoolId: string
  /** Each job is absent for people who may not do it. */
  onIssue?: () => void
  issuePending: boolean
  /** No internet: every job waits for a connection, and the PDF too, since the server makes it. */
  offline?: boolean
  onCancel?: () => void
  /** Absent for people who take no payments. */
  onRecordPayment?: () => void
  onSendReminder?: () => void
  /** Present only when the user may lower this invoice's charge (FIN-5.9). */
  onAdjustCharge?: () => void
  /** Present only when the user may apply one of the student's credit notes to this invoice. */
  onApplyCreditNote?: () => void
}

export function InvoiceDetailHeader({
  invoice,
  schoolId,
  onIssue,
  issuePending,
  offline,
  onCancel,
  onRecordPayment,
  onSendReminder,
  onAdjustCharge,
  onApplyCreditNote,
}: InvoiceDetailHeaderProps) {
  const { t, i18n } = useTranslation('payments')
  const downloadInvoice = useDownloadInvoicePdf()
  const payable = isPayable(invoice.status)
  const today = useSchoolToday()

  const menuItems: ActionsMenuItem[] = []
  if (invoice.status === 'draft') {
    if (onCancel)
    menuItems.push({
      label: t('invoiceDetail.actions.cancelDraft'),
      icon: <XCircle className="h-4 w-4" />,
      danger: true,
      disabled: offline,
      onClick: onCancel,
    })
  } else if (payable) {
    if (onAdjustCharge) {
      menuItems.push({
        label: t('invoiceDetail.actions.adjustCharge'),
        icon: <MinusCircle className="h-4 w-4" />,
        disabled: offline,
        onClick: onAdjustCharge,
      })
    }
    if (onApplyCreditNote) {
      menuItems.push({
        label: t('invoiceDetail.actions.applyCreditNote'),
        icon: <TicketPercent className="h-4 w-4" />,
        disabled: offline,
        onClick: onApplyCreditNote,
      })
    }
    if (onCancel)
    menuItems.push({
      label: t('invoices.cancelInvoice'),
      icon: <XCircle className="h-4 w-4" />,
      danger: true,
      disabled: offline,
      onClick: onCancel,
    })
  }

  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="min-w-64 flex-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="title-1 text-[rgb(var(--text-primary))]">
            {invoice.invoiceNumber || (
              <>
                {t('invoiceDetail.invoice')} <UuidBadge value={invoice.id} />
              </>
            )}
          </h1>
          <FinanceWordMark record word={invoiceWord(invoice, today, t)} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
          {invoice.studentName && (
            <span className="inline-flex items-center gap-1.5">
              <Avatar decorative name={invoice.studentName} size="xs" src={personPicture('student', invoice.studentId)} />
              {invoice.studentName}
            </span>
          )}
          {invoice.billingPeriod && (
            <>
              <span className="h-0.5 w-0.5 rounded-full bg-[rgb(var(--text-disabled))]" aria-hidden="true" />
              <span>{billingPeriodName(invoice, i18n.language)}</span>
            </>
          )}
          <span className="h-0.5 w-0.5 rounded-full bg-[rgb(var(--text-disabled))]" aria-hidden="true" />
          <span>{invoice.academicYear}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {payable && onSendReminder && (
          <Button variant="outline" onClick={onSendReminder} disabled={offline}>
            <Send className="mr-1.5 h-4 w-4" />
            {t('invoiceDetail.actions.sendReminder')}
          </Button>
        )}
        {/* The hook owns telemetry and the error toast; invoiceNumber names the file. */}
        <PdfAction
          label={t('pdf.invoice')}
          pendingLabel={t('pdf.preparing')}
          doneLabel={t('pdf.downloaded')}
          aria-label={t('pdf.downloadInvoice', { number: invoice.invoiceNumber })}
          pending={downloadInvoice.isPending}
          failed={downloadInvoice.isError}
          disabled={!schoolId || offline}
          onClick={() =>
            schoolId &&
            downloadInvoice.mutate({
              schoolId,
              invoiceId: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
            })
          }
        />
        {/* A draft is never payable, so the bill has one filled action. */}
        {(invoice.status === 'draft' ? onIssue : payable && onRecordPayment) && (
          <Button onClick={invoice.status === 'draft' ? onIssue : onRecordPayment} disabled={offline || (invoice.status === 'draft' && issuePending)}>
            {invoice.status !== 'draft' ? (
              <Wallet className="mr-1.5 h-4 w-4" />
            ) : issuePending ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Check className="mr-1.5 h-4 w-4" />
            )}
            {invoice.status === 'draft' ? t('invoiceDetail.actions.issueInvoice') : t('recordPayment.title')}
          </Button>
        )}
        <ActionsMenu items={menuItems} label={t('invoiceDetail.actions.moreActions')} />
      </div>
    </div>
  )
}
