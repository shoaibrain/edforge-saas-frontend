/**
 * Receipt header, as the receipt board draws it: one line naming the receipt
 * and when it was paid (BS first, then AD, then the time when the payment
 * carries one), the amount large with the amount in words, and the actions.
 * "Void or refund" sits behind its own menu; "Print or share" is the PDF, the
 * printable copy; Copy link shares the page itself.
 */

import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Ban, Link2, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { PdfAction } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { Payment, Receipt } from '@edforge/types'
import { useDownloadReceiptPdf } from '@edforge/finance-services'
import { ActionsMenu, FinanceWordMark, type ActionsMenuItem } from '../../shared'
import { receiptWord } from '../../../lib/finance-words'

interface ReceiptDetailHeaderProps {
  receipt: Receipt
  /** Payment status; receipts exist only for completed payments. */
  status: string
  /** A cheque's clearance, when the payment record has one. */
  clearance?: 'pending' | 'cleared' | 'bounced'
  schoolId: string
  /** When it was paid, already worded: "BS 2083/08/21 (12/06/2026), 10:31". */
  when: string
  /** The amount received, formatted. */
  amount: string
  /** The amount in words. */
  words: string
  /** The invoice this payment paid, when it paid exactly one. */
  invoice: { id: string | null; number: string } | null
  /** How many things the payment was spread over, when it was spread. */
  shareCount: number | null
  /** Absent when the payment cannot be voided, or its record could not be loaded. */
  onVoid?: () => void
  /** Absent when the payment cannot be refunded, or its record could not be loaded. */
  onRefund?: () => void
}

export function ReceiptDetailHeader({
  receipt,
  status,
  clearance,
  schoolId,
  when,
  amount,
  words,
  invoice,
  shareCount,
  onVoid,
  onRefund,
}: ReceiptDetailHeaderProps) {
  const { t } = useTranslation('payments')
  const download = useDownloadReceiptPdf()

  // A shared link must not carry `recorded`: whoever opens it would be told
  // they had just recorded the payment.
  const copyLink = () => {
    const url = new URL(window.location.href)
    url.searchParams.delete('recorded')
    const copied = navigator.clipboard?.writeText(url.toString())
    if (!copied) {
      toast.error(t('receiptDetail.copyFailed'))
      return
    }
    copied.then(
      () => toast.success(t('receiptDetail.linkCopied')),
      () => toast.error(t('receiptDetail.copyFailed')),
    )
  }

  const voidOrRefund: ActionsMenuItem[] = []
  if (onRefund) {
    voidOrRefund.push({ label: t('paymentsMonth.quick.refund'), icon: <Undo2 className="h-4 w-4" />, onClick: onRefund })
  }
  if (onVoid) {
    voidOrRefund.push({
      label: t('paymentsList.voidPayment'),
      icon: <Ban className="h-4 w-4" />,
      danger: true,
      onClick: onVoid,
    })
  }

  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="min-w-64 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-sm font-semibold text-[rgb(var(--text-secondary))]">
            {t('receiptDetail.title', { number: receipt.receiptNumber })}
            <span aria-hidden="true"> · </span>
            <span className="font-normal">{when}</span>
          </h1>
          <FinanceWordMark record word={receiptWord({ status: status as Payment['status'], gateway: receipt.gateway, clearance }, t)} />
        </div>
        <p className="figure-hero mt-1 tabular-nums text-[rgb(var(--text-primary))]">
          {amount}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[rgb(var(--text-tertiary))]">
          <span>{words}</span>
          {invoice && (
            <>
              <span aria-hidden="true">·</span>
              <span>{t('receiptDetail.paymentFor')}</span>
              {invoice.id ? (
                <Link
                  to="/invoices/$invoiceId"
                  params={{ invoiceId: invoice.id }}
                  className="inline-flex items-center gap-0.5 font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
                >
                  {invoice.number}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <span className="font-semibold">{invoice.number}</span>
              )}
            </>
          )}
          {shareCount != null && (
            <>
              <span aria-hidden="true">·</span>
              <span>{t('receiptDetail.shareCount', { count: shareCount })}</span>
            </>
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <ActionsMenu items={voidOrRefund} label={t('receiptDetail.voidOrRefund')} text={t('receiptDetail.voidOrRefund')} />
        <button
          type="button"
          onClick={copyLink}
          aria-label={t('receiptDetail.copyLink')}
          title={t('receiptDetail.copyLink')}
          className="grid h-9 w-9 place-items-center rounded-lg border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))] transition-colors hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]"
        >
          <Link2 className="h-4 w-4" />
        </button>
        <PdfAction
          label={t('receiptDetail.printOrShare')}
          pendingLabel={t('pdf.preparing')}
          doneLabel={t('pdf.downloaded')}
          aria-label={t('pdf.downloadReceipt', { number: receipt.receiptNumber })}
          pending={download.isPending}
          failed={download.isError}
          disabled={!schoolId}
          onClick={() =>
            schoolId &&
            download.mutate({
              paymentId: receipt.paymentId,
              schoolId,
              receiptNumber: receipt.receiptNumber,
            })
          }
        />
      </div>
    </div>
  )
}
