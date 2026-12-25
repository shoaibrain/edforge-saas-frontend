/**
 * Right-column sidebar: Details card (status / issued / due / billing
 * period / academic year with dual dates), Student card, and the Activity
 * timeline. Fields the invoice payload doesn't carry (grade, EMIS,
 * guardian) are omitted rather than fabricated.
 */

import { carryName } from '@edforge/config/carried-name'
import { Link } from '@tanstack/react-router'
import { ArrowRight, Info, Users } from 'lucide-react'
import { Avatar, Tooltip } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { billingPeriodName } from '@edforge/date-utils'
import type { Invoice, Payment } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { FinanceWordMark } from '../../shared'
import { invoiceWord } from '../../../lib/finance-words'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { formatDate, formatDateMedium } from '../../../utils/format-date'
import { InvoiceActivityTimeline } from './InvoiceActivityTimeline'
import { personPicture } from '@edforge/ui/avatar'
import { AuditTrailCard } from '../audit/AuditTrailCard'
import type { ReactNode } from 'react'

export interface InvoiceDetailAsideProps {
  /** Active school; enables the server audit trail card (FIN-4.9). */
  schoolId?: string
  invoice: Invoice
  payments: Payment[]
  settings: ResolvedSettings
  format: (amount: number) => string
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function KvRow({ label, value, sub }: { label: string; value: ReactNode; sub?: string | null }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm last:border-b-0">
      <span className="flex-none text-[rgb(var(--text-tertiary))]">{label}</span>
      <span className="min-w-0 text-right font-medium text-[rgb(var(--text-primary))]">
        {value}
        {sub && (
          <span className="block text-2xs font-normal text-[rgb(var(--text-tertiary))]">
            {sub}
          </span>
        )}
      </span>
    </div>
  )
}

export function InvoiceDetailAside({
  schoolId,
  invoice,
  payments,
  settings,
  format,
}: InvoiceDetailAsideProps) {
  const { t, i18n } = useTranslation('payments')
  const today = useSchoolToday()
  const issued = formatDateMedium(invoice.issuedDate, settings)
  const due = formatDateMedium(invoice.dueDate, settings)
  // `agreementApprovedBy` may be a bare user id; a person's name is the only thing worth showing.
  const approver =
    invoice.agreementApprovedBy && !UUID_RE.test(invoice.agreementApprovedBy.trim())
      ? invoice.agreementApprovedBy
      : undefined
  const approvedOn = invoice.agreementApprovedAt ? formatDate(invoice.agreementApprovedAt, settings) : undefined
  const approval =
    approver && approvedOn
      ? t('invoiceDetail.aside.approvedByOn', { name: approver, date: approvedOn })
      : approvedOn
        ? t('invoiceDetail.aside.approvedOn', { date: approvedOn })
        : approver
          ? t('invoiceDetail.aside.approvedBy', { name: approver })
          : undefined

  return (
    <div className="space-y-4">
      {/* Details */}
      <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
        <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
          <Info className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
          <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">
            {t('invoiceDetail.aside.details')}
          </h2>
        </div>
        <KvRow label={t('invoiceDetail.aside.status')} value={<FinanceWordMark word={invoiceWord(invoice, today, t)} />} />
        <KvRow
          label={t('invoiceDetail.aside.issued')}
          value={
            invoice.issuedDate
              ? issued.primary
              : t('invoiceDetail.aside.notIssuedYet')
          }
          sub={invoice.issuedDate ? issued.secondary : null}
        />
        <KvRow
          label={t('invoiceDetail.aside.due')}
          value={due.primary}
          sub={due.secondary}
        />
        {invoice.billingPeriod && (
          <KvRow label={t('invoiceDetail.aside.billingPeriod')} value={billingPeriodName(invoice, i18n.language)} />
        )}
        <KvRow label={t('invoiceDetail.aside.academicYear')} value={invoice.academicYear} />
        {invoice.agreementTermsVersion !== undefined && (
          <KvRow
            label={t('invoiceDetail.aside.agreement')}
            value={t('agreement.invoiceTermsVersion', { version: invoice.agreementTermsVersion })}
          />
        )}
        {approval && <KvRow label={t('invoiceDetail.aside.termsApproval')} value={approval} />}
        {invoice.agreementTermsHash && (
          <KvRow
            label={t('invoiceDetail.aside.termsHash')}
            value={
              <Tooltip
                content={t('invoiceDetail.aside.termsHashTooltip', { hash: invoice.agreementTermsHash })}
                side="left"
              >
                <span className="font-mono">{invoice.agreementTermsHash.slice(0, 8)}</span>
              </Tooltip>
            }
          />
        )}
      </section>

      {/* Student */}
      <section className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
        <div className="flex items-center gap-3 border-b border-[rgb(var(--border-primary))] px-4 py-3">
          <Avatar decorative name={invoice.studentName} size="sm" src={personPicture('student', invoice.studentId)} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[rgb(var(--text-primary))]">
              {invoice.studentName}
            </p>
          </div>
        </div>
        <Link
          to="/accounts/$studentId"
          params={{ studentId: invoice.studentId }}
          state={carryName(invoice.studentName)}
          className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[rgb(var(--state-success-fg))] transition-colors hover:bg-[rgb(var(--background-tertiary))] print:hidden"
        >
          <Users className="h-3.5 w-3.5" />
          {t('invoiceDetail.aside.viewStudentAccount')}
          <ArrowRight className="ml-auto h-3.5 w-3.5" />
        </Link>
      </section>

      <InvoiceActivityTimeline
        invoice={invoice}
        payments={payments}
        settings={settings}
        format={format}
      />

      {schoolId && (
        <AuditTrailCard
          schoolId={schoolId}
          entityType="INVOICE"
          entityId={invoice.id}
          settings={settings}
          format={format}
          knownStudents={invoice.studentId && invoice.studentName ? { [invoice.studentId]: invoice.studentName } : undefined}
        />
      )}
    </div>
  )
}
