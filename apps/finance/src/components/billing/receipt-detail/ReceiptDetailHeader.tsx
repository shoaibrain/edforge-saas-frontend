/**
 * Receipt header: mono receipt number + status chip, who paid and what for,
 * and the actions — Receipt PDF (the printable copy), Send to guardian, and
 * a menu with Copy link and Void payment.
 */

import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Ban, Link2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, Button, PdfAction } from '@edforge/ui'
import { getStudentAvatar } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import type { Receipt } from '@edforge/types'
import { useDownloadReceiptPdf } from '@edforge/finance-services'
import { ActionsMenu, FinanceStatusChip, notifyComingSoon, type ActionsMenuItem } from '../../shared'

interface ReceiptDetailHeaderProps {
  receipt: Receipt
  /** Payment status; receipts exist only for completed payments. */
  status: string
  schoolId: string
  /** The invoice this payment paid, when it paid exactly one. */
  invoice: { id: string | null; number: string } | null
  /** How many things the payment was spread over, when it was spread. */
  shareCount: number | null
  /** Absent when the payment record could not be loaded. */
  onVoid?: () => void
}

function Dot() {
  return <span className="h-0.5 w-0.5 rounded-full bg-[rgb(var(--text-disabled))]" aria-hidden="true" />
}

export function ReceiptDetailHeader({
  receipt,
  status,
  schoolId,
  invoice,
  shareCount,
  onVoid,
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

  const menuItems: ActionsMenuItem[] = [
    { label: t('receiptDetail.copyLink'), icon: <Link2 className="h-4 w-4" />, onClick: copyLink },
  ]
  if (onVoid) {
    menuItems.push({
      label: t('paymentsList.voidPayment'),
      icon: <Ban className="h-4 w-4" />,
      danger: true,
      onClick: onVoid,
    })
  }

  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="min-w-64 flex-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-2xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">
            {receipt.receiptNumber}
          </h1>
          <FinanceStatusChip status={status} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
          <span className="inline-flex items-center gap-1.5">
            <Avatar name={receipt.studentName} src={receipt.studentId ? getStudentAvatar(receipt.studentId) : undefined} size="xs" />
            {receipt.studentName}
          </span>
          {receipt.studentNumber && (
            <>
              <Dot />
              <span className="font-mono text-xs">{receipt.studentNumber}</span>
            </>
          )}
          {invoice && (
            <>
              <Dot />
              <span>{t('receiptDetail.paymentFor')}</span>
              {invoice.id ? (
                <Link
                  to="/invoices/$invoiceId"
                  params={{ invoiceId: invoice.id }}
                  className="inline-flex items-center gap-0.5 font-mono text-xs font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
                >
                  {invoice.number}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <span className="font-mono text-xs font-semibold">{invoice.number}</span>
              )}
            </>
          )}
          {shareCount != null && (
            <>
              <Dot />
              <span>{t('receiptDetail.shareCount', { count: shareCount })}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Button
          variant="outline"
          onClick={() =>
            notifyComingSoon(
              t('asyncJobs.comingSoon.title'),
              t('asyncJobs.comingSoon.body', { feature: t('receiptDetail.sendToGuardian') }),
            )
          }
        >
          <Send className="mr-1.5 h-4 w-4" />
          {t('receiptDetail.sendToGuardian')}
        </Button>
        <PdfAction
          label={t('pdf.receipt')}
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
        <ActionsMenu items={menuItems} label={t('receiptDetail.moreActions')} />
      </div>
    </div>
  )
}
