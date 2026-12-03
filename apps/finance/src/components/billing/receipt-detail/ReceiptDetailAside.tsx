/**
 * Right column of the receipt: the payment's details and the student. The
 * transaction id is shown only when the gateway gave one of its own — a
 * manual payment's transaction id is just its payment id.
 */

import { carryName } from '@edforge/config/carried-name'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, FileText, Info, Users } from 'lucide-react'
import { Avatar } from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { useTranslation } from '@edforge/i18n'
import type { Receipt } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { FinanceStatusChip } from '../../shared'
import { formatDate } from '../../../utils/format-date'
import { bsSubOf } from '../invoice-detail/invoice-detail-utils'
import { formatPaymentGateway } from '../invoice-detail/gateway-label'
import { avatarUrl } from '@edforge/ui/avatar'

interface ReceiptDetailAsideProps {
  receipt: Receipt
  status: string
  settings: ResolvedSettings
  /**
   * Link the student's account. Off for a family payment: it covers several
   * children, and `receipt.studentId` names only the first. The shares card
   * links each child's account instead.
   */
  showAccountLink?: boolean
}

function KvRow({ label, value, sub }: { label: string; value: ReactNode; sub?: string | null }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm last:border-b-0">
      <span className="flex-none text-[rgb(var(--text-tertiary))]">{label}</span>
      <span className="min-w-0 break-words text-right font-medium text-[rgb(var(--text-primary))]">
        {value}
        {sub && <span className="block font-mono text-2xs font-normal text-[rgb(var(--text-tertiary))]">{sub}</span>}
      </span>
    </div>
  )
}

export function ReceiptDetailAside({ receipt, status, settings, showAccountLink = true }: ReceiptDetailAsideProps) {
  const { t } = useTranslation('payments')
  const paidBs = bsSubOf(receipt.paidDate, settings)
  const hasOwnReference = !!receipt.transactionId && receipt.transactionId !== receipt.paymentId

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
        <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
          <Info className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
          <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('receiptDetail.aside.details')}</h2>
        </div>
        <KvRow
          label={t('receiptDetail.aside.receiptNo')}
          value={<span className="font-mono text-xs">{receipt.receiptNumber}</span>}
        />
        <KvRow label={t('receiptDetail.aside.status')} value={<FinanceStatusChip status={status} />} />
        <KvRow
          label={t('receiptDetail.aside.paidOn')}
          value={formatDate(receipt.paidDate, settings)}
          sub={paidBs ? `BS ${paidBs}` : null}
        />
        <KvRow label={t('receiptDetail.aside.method')} value={formatPaymentGateway(receipt.gateway, t)} />
        {hasOwnReference && (
          <KvRow
            label={t('receiptDetail.aside.reference')}
            value={<span className="font-mono text-xs">{receipt.transactionId}</span>}
          />
        )}
        {receipt.paidBy && <KvRow label={t('receiptDetail.aside.recordedBy')} value={receipt.paidBy} />}
        {receipt.schoolName && <KvRow label={t('receiptDetail.aside.issuedBy')} value={receipt.schoolName} />}
        <KvRow label={t('receiptDetail.aside.paymentId')} value={<UuidBadge value={receipt.paymentId} />} />
      </section>

      <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
        <div className="flex items-center gap-3 border-b border-[rgb(var(--border-primary))] px-4 py-3">
          <Avatar name={receipt.studentName} src={avatarUrl('student', receipt.studentId)} size="sm" />
          <p className="min-w-0 truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{receipt.studentName}</p>
        </div>
        {receipt.studentNumber && (
          <KvRow
            label={t('receiptDetail.aside.studentNo')}
            value={<span className="font-mono text-xs">{receipt.studentNumber}</span>}
          />
        )}
        {receipt.emisStudentId && (
          <KvRow
            label={t('receiptDetail.aside.emisId')}
            value={<span className="font-mono text-xs">{receipt.emisStudentId}</span>}
          />
        )}
        {showAccountLink && receipt.studentId && (
          <Link
            to="/accounts/$studentId"
            params={{ studentId: receipt.studentId }}
            state={carryName(receipt.studentName)}
            className="flex items-center gap-2 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm font-medium text-[rgb(var(--state-success-fg))] transition-colors hover:bg-[rgb(var(--background-tertiary))] print:hidden"
          >
            <Users className="h-3.5 w-3.5" />
            {t('receiptDetail.aside.viewAccount')}
            <ArrowRight className="ml-auto h-3.5 w-3.5" />
          </Link>
        )}
      </section>

      {receipt.notes && (
        <section className="flex items-start gap-2.5 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-4 py-3 text-sm leading-relaxed text-[rgb(var(--text-secondary))]">
          <FileText className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" />
          <span>{receipt.notes}</span>
        </section>
      )}
    </div>
  )
}
