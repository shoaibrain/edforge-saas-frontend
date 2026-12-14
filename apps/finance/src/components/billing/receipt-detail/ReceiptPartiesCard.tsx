/**
 * Left column of the receipt board: the child (opening their account), how
 * it was paid and who received it, then the school that issued it, with its
 * PAN and address, and any note.
 *
 * Only what the receipt carries. It names the staff member who recorded the
 * payment (`paidBy`, shown as Received by), not the guardian who paid, so
 * the board's "Paid by · relation" row is not drawn. The transaction id is
 * shown only when the gateway gave one of its own; a manual payment's is
 * just its payment id.
 */

import { carryName } from '@edforge/config/carried-name'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronRight, FileText } from 'lucide-react'
import { Avatar } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import type { Receipt } from '@edforge/types'
import { formatPaymentGateway } from '../invoice-detail/gateway-label'

interface ReceiptPartiesCardProps {
  receipt: Receipt
  /**
   * Link the student's account. Off for a family payment: it covers several
   * children, and `receipt.studentId` names only the first. The shares list
   * links each child's account instead.
   */
  showAccountLink?: boolean
}

const CARD = 'overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]'

function KvRow({ label, value, sub }: { label: string; value: ReactNode; sub?: string | null }) {
  return (
    <div className="flex items-start justify-between gap-3 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm">
      <span className="flex-none text-[rgb(var(--text-secondary))]">{label}</span>
      <span className="min-w-0 break-words text-right text-[rgb(var(--text-primary))]">
        {value}
        {sub && <span className="block font-mono text-2xs text-[rgb(var(--text-tertiary))]">{sub}</span>}
      </span>
    </div>
  )
}

export function ReceiptPartiesCard({ receipt, showAccountLink = true }: ReceiptPartiesCardProps) {
  const { t } = useTranslation('payments')
  const hasOwnReference = !!receipt.transactionId && receipt.transactionId !== receipt.paymentId
  const pan = receipt.taxBreakdown?.panNumber
  const schoolLine = [pan ? t('receiptDetail.card.pan', { pan }) : null, receipt.schoolAddress].filter(Boolean).join(' · ')

  const child = (
    <>
      <Avatar decorative name={receipt.studentName} src={personPicture('student', receipt.studentId)} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{receipt.studentName}</span>
        {receipt.studentNumber && (
          <span className="block font-mono text-2xs text-[rgb(var(--text-tertiary))]">{receipt.studentNumber}</span>
        )}
      </span>
    </>
  )

  return (
    <div className="space-y-4">
      <section className={CARD} aria-label={t('receiptDetail.card.region')}>
        {showAccountLink && receipt.studentId ? (
          <Link
            to="/accounts/$studentId"
            params={{ studentId: receipt.studentId }}
            state={carryName(receipt.studentName)}
            aria-label={t('receiptDetail.aside.viewAccount')}
            className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[rgb(var(--background-tertiary))]"
          >
            {child}
            <ChevronRight className="h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" />
          </Link>
        ) : (
          <div className="flex items-center gap-3 px-4 py-3">{child}</div>
        )}
        <KvRow label={t('receiptDetail.aside.method')} value={formatPaymentGateway(receipt.gateway, t)} />
        {hasOwnReference && (
          <KvRow
            label={t('receiptDetail.aside.reference')}
            value={<span className="font-mono text-xs">{receipt.transactionId}</span>}
          />
        )}
        {receipt.paidBy && <KvRow label={t('receiptDetail.card.receivedBy')} value={receipt.paidBy} />}
        {receipt.emisStudentId && (
          <KvRow
            label={t('receiptDetail.aside.emisId')}
            value={<span className="font-mono text-xs">{receipt.emisStudentId}</span>}
          />
        )}
      </section>

      {receipt.schoolName && (
        <section>
          <h2 className="mb-1.5 px-1 text-xs font-medium text-[rgb(var(--text-secondary))]">{t('receiptDetail.card.school')}</h2>
          <div className={`${CARD} px-4 py-3`}>
            <p className="text-sm text-[rgb(var(--text-primary))]">{receipt.schoolName}</p>
            {schoolLine && <p className="font-mono text-2xs text-[rgb(var(--text-tertiary))]">{schoolLine}</p>}
          </div>
        </section>
      )}

      {receipt.notes && (
        <section className="flex items-start gap-2.5 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-4 py-3 text-sm leading-relaxed text-[rgb(var(--text-secondary))]">
          <FileText className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" />
          <span>{receipt.notes}</span>
        </section>
      )}
    </div>
  )
}
