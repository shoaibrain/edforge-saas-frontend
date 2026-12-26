/**
 * FIN-AG.11 — the agreements that apply to this student, one card each, with
 * the figures the server derives from invoices. Nothing here feeds the
 * account's balance: an agreement is not a charge until an invoice is issued.
 */

import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { readApiError } from '@edforge/api-client/errors'
import { useStudentAgreementSummary } from '@edforge/finance-services'
import type { StudentAgreementSummaryItem } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatDateAdBs } from '../../../utils/format-date'
import { FinanceWordMark } from '../../shared'
import { planWord } from '../../../lib/finance-words'
import { feeTypeLabel } from '../../shared/fee-types'

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm">
      <dt className="text-[rgb(var(--text-tertiary))]">{label}</dt>
      <dd className="text-right font-medium tabular-nums text-[rgb(var(--text-primary))]">{value}</dd>
    </div>
  )
}

function AgreementCard({
  item,
  settings,
  format,
}: {
  item: StudentAgreementSummaryItem
  settings: ResolvedSettings
  format: (amount: number) => string
}) {
  const { t } = useTranslation('payments')
  const money = (n: unknown) => (typeof n === 'number' ? format(n) : '—')
  const feeTypes = item.coveredFeeTypes ?? []

  return (
    <section
      aria-label={item.title}
      className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]"
    >
      <div className="flex items-start gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('studentAccount.agreement.title')}</p>
          <Link
            to="/agreements/$agreementId"
            params={{ agreementId: item.agreementId }}
            className="block truncate text-sm font-semibold text-[rgb(var(--text-primary))] hover:underline"
          >
            {item.title}
          </Link>
        </div>
        <FinanceWordMark word={planWord(item.status, t)} />
      </div>
      <dl>
        {item.termsVersion != null && (
          <Figure label={t('studentAccount.agreement.terms')} value={t('agreement.termsVersion', { version: item.termsVersion })} />
        )}
        <div className="px-4 py-2.5 text-sm">
          <dt className="text-[rgb(var(--text-tertiary))]">{t('studentAccount.agreement.effective')}</dt>
          <dd className="mt-0.5 font-medium text-[rgb(var(--text-primary))]">
            {t('agreement.effectivePeriod', {
              from: formatDateAdBs(item.effectiveFrom, settings),
              to: formatDateAdBs(item.effectiveTo, settings),
            })}
          </dd>
        </div>
        <Figure
          label={t('agreement.coveredFeeTypes')}
          value={feeTypes.length ? feeTypes.map((f) => feeTypeLabel(t, f)).join(', ') : '—'}
        />
        <Figure label={t('studentAccount.agreement.allocation')} value={money(item.allocation)} />
        <Figure label={t('studentAccount.agreement.billed')} value={money(item.billed)} />
        <Figure label={t('studentAccount.agreement.paid')} value={money(item.paid)} />
        <Figure label={t('studentAccount.agreement.outstanding')} value={money(item.outstanding)} />
        <Figure label={t('studentAccount.agreement.notYetBilled')} value={money(item.notYetBilled)} />
      </dl>
      <p className="border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-xs text-[rgb(var(--text-tertiary))]">
        {t('studentAccount.agreement.notACharge')}
      </p>
      <Link
        to="/agreements/$agreementId"
        params={{ agreementId: item.agreementId }}
        className="flex items-center gap-2 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm font-semibold text-[rgb(var(--state-success-fg))] hover:bg-[rgb(var(--background-tertiary))]"
      >
        {t('studentAccount.agreement.open')}
        <ArrowUpRight className="ml-auto h-3.5 w-3.5" aria-hidden="true" />
      </Link>
      {item.agreementChainId && (
        <Link
          to="/invoices"
          search={{ agreementChainId: item.agreementChainId, agreementTitle: item.title }}
          className="flex items-center gap-2 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm font-semibold text-[rgb(var(--state-success-fg))] hover:bg-[rgb(var(--background-tertiary))]"
        >
          {t('studentAccount.agreement.viewInvoices')}
          <ArrowUpRight className="ml-auto h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </section>
  )
}

export function AccountAgreementCard({
  schoolId,
  studentId,
  settings,
  format,
}: {
  schoolId: string
  studentId: string
  settings: ResolvedSettings
  format: (amount: number) => string
}) {
  const { t } = useTranslation('payments')
  const query = useStudentAgreementSummary(schoolId, studentId)
  // A read that failed, or never ran offline, must not read as "no agreement".
  const unread = query.data === undefined && (query.isError || query.fetchStatus === 'paused')
  const status = query.isError ? readApiError(query.error).status : undefined
  if (unread && status !== 403 && status !== 404) {
    return (
      <section
        aria-label={t('studentAccount.agreement.title')}
        className="rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-4 py-3"
      >
        <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
          {t('studentAccount.agreementHistory.failed')}{' '}
          <button type="button" className="font-semibold underline" onClick={() => void query.refetch()}>
            {t('studentAccount.agreementHistory.retry')}
          </button>
        </p>
      </section>
    )
  }
  const items = query.data?.items ?? []
  if (items.length === 0) return null
  return (
    <>
      {items.map((item) => (
        <AgreementCard key={item.agreementId} item={item} settings={settings} format={format} />
      ))}
    </>
  )
}
