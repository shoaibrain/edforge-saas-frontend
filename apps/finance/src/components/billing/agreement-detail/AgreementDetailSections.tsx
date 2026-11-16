/**
 * The agreement page's sections: the money band, one row per covered
 * student, the invoices the agreement priced, the merged history, the payer,
 * the terms, and the banner a draft, cancelled, expired or superseded
 * agreement carries.
 */

import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Ban, Check, FileText, Plus, Wallet, AlertTriangle, Coins, Receipt, CalendarClock } from 'lucide-react'
import { Avatar, StatBand, buttonVariants, cn, type StatMetric } from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { useTranslation } from '@edforge/i18n'
import type { AgreementDetail, AgreementRelatedInvoice, AgreementStudentRef, AgreementVersion } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { avatarUrl } from '@edforge/ui/avatar'
import { formatDate, formatDateTime } from '../../../utils/format-date'
import { bsSubOf } from '../invoice-detail/invoice-detail-utils'
import { FinanceStatusChip } from '../../shared'
import { feeTypeLabel } from '../../shared/fee-types'
import {
  activationOf,
  agreedTotal,
  billedInvoices,
  cancellationOf,
  collectedPercent,
  daysInclusive,
  historyItems,
  invoiceDaysLate,
  lateSummary,
  studentDaysLate,
  studentShares,
  type AgreementTotals,
} from './agreement-figures'

type Format = (amount: number, options?: { decimals?: number }) => string

const card = 'overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]'
const cardHead = 'flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[rgb(var(--border-primary))] px-4 py-3'
const cardTitle = 'text-sm font-semibold text-[rgb(var(--text-primary))]'
const muted = 'text-[rgb(var(--text-tertiary))]'
const countChip = 'rounded-full bg-[rgb(var(--background-tertiary))] px-2 py-0.5 text-xs font-medium tabular-nums text-[rgb(var(--text-secondary))]'
const chip = 'inline-flex h-5 items-center whitespace-nowrap rounded-full px-2 text-xs font-medium'
const chipLate = `${chip} bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]`
const chipPaid = `${chip} bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]`
const chipWarn = `${chip} bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]`
const linkAccent = 'inline-flex items-center gap-0.5 font-semibold text-[rgb(var(--state-success-fg))] hover:underline'

function DateCell({ date, settings }: { date?: string; settings: ResolvedSettings }) {
  if (!date) return <span className={muted}>—</span>
  const bs = bsSubOf(date, settings)
  return (
    <>
      {formatDate(date, settings)}
      {bs && <span className={cn('block text-xs', muted)}>{bs}</span>}
    </>
  )
}

/** "Name" for an actor id the server could name; undefined otherwise (the id itself is never shown). */
function actorName(detail: AgreementDetail, id: string | undefined): string | undefined {
  return id ? detail.actorNames?.[id] : undefined
}

// ============================================================================
// MONEY BAND
// ============================================================================

export function AgreementFiguresBand({
  detail,
  totals,
  format,
}: {
  detail: AgreementDetail
  totals: AgreementTotals
  format: Format
}) {
  const { t } = useTranslation('payments')
  const late = lateSummary(detail.relatedInvoices ?? [])
  const percent = collectedPercent(totals)
  const ended = detail.status === 'cancelled' || detail.status === 'expired'
  const fees = detail.coveredFeeTypes.map((ft) => feeTypeLabel(t, ft)).join(', ')

  const fifth: StatMetric = detail.status === 'cancelled'
    ? (() => {
        const from = activationOf(detail)?.changedAt
        const to = cancellationOf(detail)?.changedAt
        const days = from && to ? daysInclusive(from, to) : null
        return {
          label: t('agreement.page.figures.inForce'),
          value: days ? t('agreement.page.figures.inForceDays', { count: days }) : '—',
          icon: <CalendarClock className="h-4 w-4" />,
          state: 'muted',
        }
      })()
    : {
        label: t('agreement.page.figures.notYetBilled'),
        value: totals.notYetBilled > 0 ? format(totals.notYetBilled) : t('agreement.page.figures.nothing'),
        icon: <CalendarClock className="h-4 w-4" />,
        state: totals.notYetBilled > 0 ? 'warn' : 'muted',
        sub: totals.notYetBilled > 0 ? undefined : t('agreement.page.figures.everyoneBilled'),
      }

  const metrics: StatMetric[] = [
    {
      label: t('agreement.page.figures.agreed'),
      value: format(totals.agreed),
      icon: <Coins className="h-4 w-4" />,
      primary: true,
      sub: t('agreement.page.figures.agreedSub', { fees, count: detail.studentIds.length }),
    },
    {
      label: t('agreement.page.figures.billed'),
      value: format(totals.billed),
      icon: <FileText className="h-4 w-4" />,
      sub: t('agreement.page.figures.billedSub', { count: totals.invoiceCount }),
    },
    {
      label: t('agreement.page.figures.collected'),
      value: format(totals.collected),
      icon: <Receipt className="h-4 w-4" />,
      state: totals.collected > 0 ? 'good' : 'normal',
      sub: percent === null ? t('agreement.page.figures.nothingBilled') : t('agreement.page.figures.collectedSub', { percent }),
    },
    {
      label: ended ? t('agreement.page.figures.stillOwed') : t('agreement.page.figures.outstanding'),
      value: totals.outstanding > 0 ? format(totals.outstanding) : t('agreement.page.figures.nothing'),
      icon: <AlertTriangle className="h-4 w-4" />,
      state: late.count > 0 ? 'critical' : 'normal',
      sub: late.count > 0
        ? t('studentAccount.band.overdueSub', { count: late.count, days: late.oldestDaysLate })
        : totals.outstanding > 0 ? t('agreement.page.figures.notLate') : undefined,
    },
    fifth,
  ]
  return <StatBand metrics={metrics} ariaLabel={t('agreement.page.figures.label')} />
}

// ============================================================================
// STUDENTS
// ============================================================================

function StudentIdentity({
  student,
  studentId,
  known,
}: {
  student?: AgreementStudentRef
  studentId: string
  /** False when the server sent no student list (an older server): show the id, never "Unknown student". */
  known: boolean
}) {
  const { t } = useTranslation('payments')
  if (!known) return <UuidBadge value={studentId} />
  if (!student?.resolved || !student.name) {
    return (
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-sm font-bold text-[rgb(var(--text-tertiary))]" aria-hidden="true">?</span>
        <div className="min-w-0">
          <span className="text-sm font-semibold italic text-[rgb(var(--text-secondary))]">{t('agreement.detail.unknownStudent')}</span>
          <div className="text-xs"><UuidBadge value={studentId} /></div>
        </div>
      </div>
    )
  }
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={student.name} src={avatarUrl('student', studentId)} size="md" />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/accounts/$studentId" params={{ studentId }} className="text-base font-semibold text-[rgb(var(--text-primary))] hover:underline">
            {student.name}
          </Link>
          {student.gradeLevel && (
            <span className="inline-grid h-5 place-items-center rounded-md bg-[rgb(var(--accent-academics)/0.12)] px-2 text-xs font-semibold text-[rgb(var(--accent-academics-text))]">
              {t('studentAccount.page.grade', { grade: student.gradeLevel })}
            </span>
          )}
          {student.atSchool === false && <span className={chipWarn}>{t('agreement.page.students.leftSchool')}</span>}
        </div>
        <div className={cn('mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs', muted)}>
          {student.studentNumber && <span className="font-mono tabular-nums">{student.studentNumber}</span>}
          <a href={`/academics/students/${studentId}`} className={linkAccent}>
            {t('agreement.page.students.profile')}
            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  )
}

export function AgreementStudentsCard({
  detail,
  format,
  showProgress,
}: {
  detail: AgreementDetail
  format: Format
  /** False for a draft or a never-activated agreement: shares only. */
  showProgress: boolean
}) {
  const { t } = useTranslation('payments')
  const shares = studentShares(detail.terms)
  const total = agreedTotal(detail.terms)
  const byId = new Map((detail.students ?? []).map((st) => [st.studentId, st]))
  const invoices = billedInvoices(detail.relatedInvoices ?? [])
  const single = detail.studentIds.length === 1

  return (
    <section className={card} aria-labelledby="agreement-students-title">
      <div className={cardHead}>
        <h2 id="agreement-students-title" className={cardTitle}>{t('agreement.students')}</h2>
        <span className={countChip}>{detail.studentIds.length}</span>
        <span className="flex-1" />
        {!single && (
          <span className={cn('text-sm', muted)}>{t('agreement.page.students.shareOf', { total: format(total, { decimals: 0 }) })}</span>
        )}
      </div>
      <ul>
        {detail.studentIds.map((studentId, i) => {
          const student = byId.get(studentId)
          const share = shares.get(studentId) ?? 0
          const progress = student?.progress
          const theirs = invoices.filter((inv) => inv.studentId === studentId)
          const daysLate = studentDaysLate(studentId, invoices)
          const paidPct = progress && progress.allocation > 0 ? Math.min(100, (progress.paid / progress.allocation) * 100) : 0
          const duePct = progress && progress.allocation > 0 ? Math.min(100 - paidPct, (progress.outstanding / progress.allocation) * 100) : 0
          const name = student?.name ?? ''
          return (
            <li key={studentId} className={cn('flex flex-wrap items-center gap-x-5 gap-y-3 p-4', i > 0 && 'border-t border-[rgb(var(--border-primary))]')}>
              <div className="min-w-0 flex-[1_1_260px]">
                <StudentIdentity student={student} studentId={studentId} known={Array.isArray(detail.students)} />
              </div>
              <div className="flex-[0_0_110px] text-right">
                <div className="text-base font-bold tabular-nums text-[rgb(var(--text-primary))]">{format(share, { decimals: 0 })}</div>
                {!single && total > 0 && (
                  <div className={cn('text-xs', muted)}>{t('agreement.page.students.share', { percent: Math.round((share / total) * 100) })}</div>
                )}
              </div>
              {showProgress && progress && (
                <div className="min-w-0 flex-[1_1_220px]">
                  {progress.billed > 0 ? (
                    <>
                      <div
                        role="img"
                        aria-label={t('agreement.page.students.progressLabel', { paid: format(progress.paid), due: format(progress.outstanding) })}
                        className="flex h-1.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]"
                      >
                        <span className="block h-1.5 bg-[rgb(var(--state-success-fg))]" style={{ width: `${paidPct}%` }} />
                        <span className="block h-1.5 bg-[rgb(var(--state-danger-fg))]" style={{ width: `${duePct}%` }} />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[rgb(var(--text-secondary))]">
                        <span className="tabular-nums">
                          {t('agreement.page.students.paid', { amount: format(progress.paid, { decimals: 0 }) })}
                          {progress.outstanding > 0 && (
                            <>
                              {' · '}
                              <b className="font-semibold text-[rgb(var(--state-danger-fg))]">
                                {t('agreement.page.students.due', { amount: format(progress.outstanding, { decimals: 0 }) })}
                              </b>
                            </>
                          )}
                        </span>
                        {daysLate > 0 ? (
                          <span className={chipLate}>{t('studentAccount.owed.late', { count: daysLate })}</span>
                        ) : progress.outstanding === 0 && progress.notYetBilled === 0 ? (
                          <span className={chipPaid}>{t('agreement.page.students.paidInFull')}</span>
                        ) : null}
                      </div>
                    </>
                  ) : (
                    <span className={chipWarn}>{t('agreement.page.students.notBilled')}</span>
                  )}
                </div>
              )}
              <div className="flex min-w-0 flex-[0_1_180px] flex-col items-start gap-1.5">
                {theirs.map((inv) => (
                  <Link
                    key={inv.invoiceId}
                    to="/invoices/$invoiceId"
                    params={{ invoiceId: inv.invoiceId }}
                    className="font-mono text-sm font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
                  >
                    {inv.invoiceNumber || inv.invoiceId}
                  </Link>
                ))}
                {showProgress && progress && progress.outstanding > 0 && student?.resolved && (
                  <Link
                    to="/payments/record"
                    search={{ studentId, studentName: name }}
                    className={cn(buttonVariants({ size: 'sm' }))}
                  >
                    <Wallet className="h-4 w-4" aria-hidden="true" />
                    {t('studentAccount.page.recordPayment')}
                  </Link>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {detail.terms.agreementType === 'per_student' && <PerStudentLines detail={detail} format={format} />}
    </section>
  )
}

/** Per-student terms: a student × fee type grid of the agreed amounts. */
function PerStudentLines({ detail, format }: { detail: AgreementDetail; format: Format }) {
  const { t } = useTranslation('payments')
  if (detail.terms.agreementType !== 'per_student') return null
  const lines = detail.terms.lines
  const feeTypes = [...new Set(lines.map((l) => l.feeType ?? ''))]
  const names = new Map((detail.students ?? []).map((st) => [st.studentId, st.name]))
  const cell = (studentId: string, feeType: string) =>
    lines.filter((l) => l.studentId === studentId && (l.feeType ?? '') === feeType).reduce((s, l) => s + l.amount, 0)
  return (
    <div className="overflow-x-auto border-t border-[rgb(var(--border-primary))]">
      <table className="w-full text-sm">
        <caption className="sr-only">{t('agreement.detail.perStudentLines')}</caption>
        <thead>
          <tr className="bg-[rgb(var(--background-secondary))] text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
            <th className="px-4 py-2.5 font-semibold">{t('agreement.detail.student')}</th>
            {feeTypes.map((ft) => (
              <th key={ft} className="px-4 py-2.5 text-right font-semibold">{ft ? feeTypeLabel(t, ft) : '—'}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {detail.studentIds.map((studentId) => (
            <tr key={studentId} className="border-t border-[rgb(var(--border-primary))]">
              <td className="px-4 py-2.5 text-[rgb(var(--text-primary))]">{names.get(studentId) ?? <UuidBadge value={studentId} />}</td>
              {feeTypes.map((ft) => (
                <td key={ft} className="px-4 py-2.5 text-right tabular-nums">{format(cell(studentId, ft), { decimals: 0 })}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ============================================================================
// INVOICES
// ============================================================================

export function AgreementInvoicesCard({
  detail,
  settings,
  format,
}: {
  detail: AgreementDetail
  settings: ResolvedSettings
  format: Format
}) {
  const { t } = useTranslation('payments')
  const invoices = detail.relatedInvoices ?? []
  const names = new Map((detail.students ?? []).map((st) => [st.studentId, st]))
  const th = 'whitespace-nowrap bg-[rgb(var(--background-secondary))] px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
  const td = 'whitespace-nowrap px-4 py-3 align-top'

  return (
    <section className={card} aria-labelledby="agreement-invoices-title">
      <div className={cardHead}>
        <h2 id="agreement-invoices-title" className={cardTitle}>{t('agreement.detail.relatedInvoices')}</h2>
        <span className={countChip}>{invoices.length}</span>
        <span className="flex-1" />
        {detail.agreementChainId && (
          <Link to="/invoices" search={{ agreementChainId: detail.agreementChainId, agreementTitle: detail.title }} className={cn(linkAccent, 'text-sm')}>
            {t('agreement.detail.viewInvoices')}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>
      {invoices.length === 0 ? (
        <p className={cn('px-4 py-4 text-sm', muted)}>{t('agreement.detail.noRelatedInvoices')}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className={th}>{t('agreement.detail.invoice')}</th>
                  <th className={th}>{t('agreement.detail.student')}</th>
                  <th className={th}>{t('agreement.detail.issued')}</th>
                  <th className={th}>{t('agreement.page.invoices.due')}</th>
                  <th className={th}>{t('invoices.status')}</th>
                  <th className={cn(th, 'text-right')}>{t('agreement.page.invoices.share')}</th>
                  <th className={cn(th, 'text-right')}>{t('agreement.page.invoices.total')}</th>
                  <th className={cn(th, 'text-right')}>{t('agreement.page.invoices.stillDue')}</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <InvoiceRow key={inv.invoiceId} inv={inv} student={inv.studentId ? names.get(inv.studentId) : undefined} settings={settings} format={format} td={td} />
                ))}
              </tbody>
            </table>
          </div>
          <p className={cn('border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-2.5 text-xs', muted)}>
            {t('agreement.page.invoices.footnote')}
          </p>
        </>
      )}
    </section>
  )
}

function InvoiceRow({
  inv,
  student,
  settings,
  format,
  td,
}: {
  inv: AgreementRelatedInvoice
  student?: AgreementStudentRef
  settings: ResolvedSettings
  format: Format
  td: string
}) {
  const { t } = useTranslation('payments')
  const other = typeof inv.agreementShare === 'number' ? Math.round((inv.amount - inv.agreementShare) * 100) / 100 : 0
  const daysLate = invoiceDaysLate(inv)
  const settled = inv.status === 'cancelled' || inv.status === 'written_off' || inv.status === 'draft'
  return (
    <tr className="border-t border-[rgb(var(--border-primary))]">
      <td className={td}>
        <Link to="/invoices/$invoiceId" params={{ invoiceId: inv.invoiceId }} className="font-mono font-semibold text-[rgb(var(--state-success-fg))] hover:underline">
          {inv.invoiceNumber || inv.invoiceId}
        </Link>
      </td>
      <td className={td}>
        {student?.resolved && student.name && inv.studentId ? (
          <Link to="/accounts/$studentId" params={{ studentId: inv.studentId }} className="font-medium text-[rgb(var(--text-primary))] hover:underline">
            {student.name}
          </Link>
        ) : (
          <span className={muted}>—</span>
        )}
      </td>
      <td className={td}><DateCell date={inv.issuedDate} settings={settings} /></td>
      <td className={td}><DateCell date={inv.dueDate} settings={settings} /></td>
      <td className={td}>
        <div className="flex flex-col items-start gap-1">
          <FinanceStatusChip status={inv.status} />
          {daysLate > 0 && <span className={chipLate}>{t('studentAccount.owed.late', { count: daysLate })}</span>}
        </div>
      </td>
      <td className={cn(td, 'text-right font-semibold tabular-nums')}>
        {typeof inv.agreementShare === 'number' ? format(inv.agreementShare) : <span className={muted}>—</span>}
      </td>
      <td className={cn(td, 'text-right tabular-nums')}>
        {format(inv.amount)}
        {other > 0 && <span className={cn('block text-xs', muted)}>{t('agreement.page.invoices.otherFees', { amount: format(other) })}</span>}
      </td>
      <td className={cn(td, 'text-right tabular-nums')}>
        {typeof inv.amountDue !== 'number' || settled ? (
          <span className={muted}>—</span>
        ) : inv.amountDue > 0 ? (
          <b className="font-bold text-[rgb(var(--state-danger-fg))]">{format(inv.amountDue)}</b>
        ) : (
          <span className="text-[rgb(var(--state-success-fg))]">{format(0)}</span>
        )}
      </td>
    </tr>
  )
}

// ============================================================================
// HISTORY
// ============================================================================

export function AgreementHistoryCard({ detail, settings }: { detail: AgreementDetail; settings: ResolvedSettings }) {
  const { t } = useTranslation('payments')
  const { items, fromStatusHistory } = historyItems(detail)
  const names = new Map((detail.students ?? []).map((st) => [st.studentId, st.name]))

  const dot = (tone: 'ok' | 'muted' | 'warn', icon: React.ReactNode) => (
    <span
      className={cn(
        'grid h-7 w-7 flex-none place-items-center rounded-full',
        tone === 'ok' && 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
        tone === 'muted' && 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
        tone === 'warn' && 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
      )}
      aria-hidden="true"
    >
      {icon}
    </span>
  )

  return (
    <section className={card} aria-labelledby="agreement-history-title">
      <div className={cardHead}>
        <h2 id="agreement-history-title" className={cardTitle}>{t('agreement.page.history.title')}</h2>
        <span className="flex-1" />
        <span className={cn('text-sm', muted)}>{t('agreement.page.history.newestFirst')}</span>
      </div>
      {items.length === 0 ? (
        <p className={cn('px-4 py-4 text-sm', muted)}>{t('agreement.detail.noStatusHistory')}</p>
      ) : (
        <ol>
          {items.map((item, i) => {
            let tone: 'ok' | 'muted' | 'warn' = 'muted'
            let icon: React.ReactNode = <Plus className="h-3.5 w-3.5" />
            let title = ''
            let sub: React.ReactNode = null
            let reason: string | undefined
            let when = item.at
            let dateOnly = false
            if (item.kind === 'invoices') {
              icon = <FileText className="h-3.5 w-3.5" />
              title = t('agreement.page.history.invoicesIssued', { count: item.invoices.length })
              dateOnly = true
              when = item.invoices[0].issuedDate
              sub = item.invoices.map((inv, j) => (
                <span key={inv.invoiceId}>
                  {j > 0 && ' · '}
                  <Link to="/invoices/$invoiceId" params={{ invoiceId: inv.invoiceId }} className="font-mono text-[rgb(var(--state-success-fg))] hover:underline">
                    {inv.invoiceNumber || inv.invoiceId}
                  </Link>
                  {inv.studentId && names.get(inv.studentId) && ` ${t('agreement.page.history.to', { name: names.get(inv.studentId) })}`}
                </span>
              ))
            } else if (item.kind === 'audit') {
              const action = item.entry.action.replace(/^finance\.agreement\./, '')
              title = t(`agreement.detail.auditAction.${action}`, { defaultValue: item.entry.action })
              if (action === 'activated') { tone = 'ok'; icon = <Check className="h-3.5 w-3.5" /> }
              if (action === 'cancelled') icon = <Ban className="h-3.5 w-3.5" />
              if (action === 'overridden') { tone = 'warn'; icon = <AlertTriangle className="h-3.5 w-3.5" /> }
              sub = t('agreement.page.history.by', { actor: item.entry.actor })
              reason = item.entry.reason
            } else {
              const to = item.entry.to
              title = to === 'active'
                ? t('agreement.detail.auditAction.activated')
                : to === 'cancelled'
                  ? t('agreement.detail.auditAction.cancelled')
                  : t('agreement.detail.transition', {
                    from: t(`status.${item.entry.from}`, { defaultValue: item.entry.from }),
                    to: t(`status.${to}`, { defaultValue: to }),
                  })
              if (to === 'active') { tone = 'ok'; icon = <Check className="h-3.5 w-3.5" /> }
              if (to === 'cancelled') icon = <Ban className="h-3.5 w-3.5" />
              const actor = actorName(detail, item.entry.changedBy)
              sub = actor ? t('agreement.page.history.by', { actor }) : null
              reason = item.entry.reason
            }
            const bs = bsSubOf(when, settings)
            return (
              <li key={`${item.kind}-${item.at}-${i}`} className={cn('flex gap-3 px-4 py-3', i > 0 && 'border-t border-[rgb(var(--border-primary))]')}>
                {dot(tone, icon)}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[rgb(var(--text-primary))]">{title}</div>
                  {sub && <div className={cn('mt-0.5 text-xs', muted)}>{sub}</div>}
                  {reason && <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">“{reason}”</p>}
                </div>
                <span className={cn('flex-none text-right text-xs', muted)}>
                  {dateOnly ? formatDate(when, settings) : formatDateTime(when, settings)}
                  {bs && <span className="block">{bs}</span>}
                </span>
              </li>
            )
          })}
        </ol>
      )}
      {fromStatusHistory && items.some((it) => it.kind === 'status') && (
        <p className={cn('border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-2.5 text-xs', muted)}>
          {t('agreement.page.history.fromStatusHistory')}
        </p>
      )}
    </section>
  )
}

// ============================================================================
// RIGHT COLUMN — PAYER, TERMS, NOTES
// ============================================================================

function Kv({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm">
      <dt className={cn('flex-none', muted)}>{label}</dt>
      <dd className="min-w-0 text-right font-medium text-[rgb(var(--text-primary))]">{children}</dd>
    </div>
  )
}

export function AgreementPayerCard({ detail }: { detail: AgreementDetail }) {
  const { t } = useTranslation('payments')
  const ended = detail.status === 'cancelled' || detail.status === 'expired'
  const { payer } = detail
  return (
    <section className={card} aria-labelledby="agreement-payer-title">
      <div className={cardHead}><h2 id="agreement-payer-title" className={cardTitle}>{t('agreement.payer')}</h2></div>
      <div className="flex items-center gap-3 px-4 py-3.5">
        <Avatar name={payer.name} size="md" />
        <div className="min-w-0">
          <div className="text-base font-semibold text-[rgb(var(--text-primary))]">{payer.name}</div>
          <div className={cn('text-xs', muted)}>
            {t(ended ? 'agreement.page.payer.paidFor' : 'agreement.page.payer.paysFor', { count: detail.studentIds.length })}
          </div>
        </div>
      </div>
      <dl>
        <Kv label={t('agreement.page.payer.phone')}>
          {payer.phone ? <a href={`tel:${payer.phone}`} className="tabular-nums text-[rgb(var(--state-success-fg))] hover:underline">{payer.phone}</a> : <span className={cn('font-normal', muted)}>{t('agreement.page.payer.notRecorded')}</span>}
        </Kv>
        <Kv label={t('agreement.page.payer.email')}>
          {payer.email ? <a href={`mailto:${payer.email}`} className="text-[rgb(var(--state-success-fg))] hover:underline">{payer.email}</a> : <span className={cn('font-normal', muted)}>{t('agreement.page.payer.notRecorded')}</span>}
        </Kv>
        <Kv label={t('agreement.page.payer.family')}>
          {detail.familyId ? t('agreement.page.payer.linked') : <span className={cn('font-normal', muted)}>{t('agreement.page.payer.notLinked')}</span>}
        </Kv>
      </dl>
    </section>
  )
}

export function AgreementTermsCard({
  detail,
  versions,
  settings,
}: {
  detail: AgreementDetail
  /** Every version of the chain; listed when there is more than one. */
  versions: AgreementVersion[]
  settings: ResolvedSettings
}) {
  const { t } = useTranslation('payments')
  const ended = detail.status === 'cancelled' || detail.status === 'expired' || detail.status === 'superseded'
  const approver = actorName(detail, detail.approvedBy)
  const approvedAt = detail.approvedAt ?? activationOf(detail)?.changedAt
  return (
    <section className={card} aria-labelledby="agreement-terms-title">
      <div className={cardHead}>
        <h2 id="agreement-terms-title" className={cardTitle}>{t('agreement.detail.terms')}</h2>
      </div>
      <div className="px-4 pb-3 pt-3.5">
        <div className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
          {t(ended ? 'agreement.page.terms.replaced' : 'agreement.page.terms.replaces')}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {detail.coveredFeeTypes.map((ft) => (
            <span key={ft} className={cn(chip, 'bg-[rgb(var(--background-tertiary))] font-semibold text-[rgb(var(--text-primary))]')}>{feeTypeLabel(t, ft)}</span>
          ))}
        </div>
        {!ended && <p className="mt-2 text-sm text-[rgb(var(--text-secondary))]">{t('agreement.page.terms.replacesBody')}</p>}
      </div>
      <dl>
        <Kv label={t('agreement.list.type')}>{t(`agreement.type.${detail.agreementType}`)}</Kv>
        <Kv label={t('agreement.page.terms.paymentPlan')}>
          {t(`agreement.wizard.frequency.${detail.billingFrequency}`, { defaultValue: detail.billingFrequency })}
        </Kv>
        {approver && <Kv label={t('agreement.page.terms.approvedBy')}>{approver}</Kv>}
        {approvedAt && <Kv label={t('agreement.page.terms.approved')}>{formatDate(approvedAt, settings)}</Kv>}
        <Kv label={t('agreement.page.terms.agreementId')}><UuidBadge value={detail.id} /></Kv>
      </dl>
      {versions.length > 1 && (
        <div className="border-t border-[rgb(var(--border-primary))] px-4 py-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('agreement.detail.versions')}</div>
          <ul className="mt-2 space-y-1.5">
            {[...versions].sort((a, b) => (b.termsVersion ?? b.version) - (a.termsVersion ?? a.version)).map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-2 text-sm">
                {v.id === detail.id ? (
                  <span className="font-semibold text-[rgb(var(--text-primary))]">
                    {t('agreement.termsVersion', { version: v.termsVersion ?? v.version })} · {t('agreement.detail.currentVersion')}
                  </span>
                ) : (
                  <Link to="/agreements/$agreementId" params={{ agreementId: v.id }} className="font-medium text-[rgb(var(--state-success-fg))] hover:underline">
                    {t('agreement.termsVersion', { version: v.termsVersion ?? v.version })}
                  </Link>
                )}
                <FinanceStatusChip status={v.status} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className={cn('border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-xs', muted)}>{t('agreement.page.terms.oneInvoice')}</p>
    </section>
  )
}

export function AgreementNotesCard({ notes }: { notes: string }) {
  const { t } = useTranslation('payments')
  return (
    <section className={card} aria-labelledby="agreement-notes-title">
      <div className={cardHead}><h2 id="agreement-notes-title" className={cardTitle}>{t('agreement.detail.notes')}</h2></div>
      <p className="whitespace-pre-line px-4 py-3 text-sm leading-relaxed text-[rgb(var(--text-secondary))]">{notes}</p>
    </section>
  )
}

// ============================================================================
// STATUS BANNER
// ============================================================================

export function AgreementStatusBanner({
  detail,
  versions,
  totals,
  settings,
  format,
}: {
  detail: AgreementDetail
  versions: AgreementVersion[]
  totals: AgreementTotals | null
  settings: ResolvedSettings
  format: Format
}) {
  const { t } = useTranslation('payments')
  const box = 'flex gap-3.5 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-4'
  const icon = (node: React.ReactNode) => (
    <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]" aria-hidden="true">{node}</span>
  )

  if (detail.status === 'draft') {
    return (
      <div role="status" className={box}>
        {icon(<FileText className="h-4 w-4" />)}
        <p className="self-center text-sm text-[rgb(var(--text-secondary))]">{t('agreement.page.banner.draft')}</p>
      </div>
    )
  }

  if (detail.status === 'superseded') {
    const current = versions.find((v) => v.status === 'active')
    return (
      <div role="status" className={box}>
        {icon(<FileText className="h-4 w-4" />)}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 self-center text-sm">
          <p className="flex-[1_1_260px] text-[rgb(var(--text-secondary))]">{t('agreement.page.banner.superseded')}</p>
          {current && (
            <Link to="/agreements/$agreementId" params={{ agreementId: current.id }} className={linkAccent}>
              {t('agreement.page.banner.goToCurrent', { version: current.termsVersion ?? current.version })}
            </Link>
          )}
        </div>
      </div>
    )
  }

  if (detail.status === 'expired') {
    return (
      <div role="status" className={box}>
        {icon(<CalendarClock className="h-4 w-4" />)}
        <div className="min-w-0 text-sm">
          <div className="font-semibold text-[rgb(var(--text-primary))]">{t('agreement.page.banner.expiredTitle', { date: formatDate(detail.effectiveTo, settings) })}</div>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">{t('agreement.page.banner.expiredBody')}</p>
        </div>
      </div>
    )
  }

  if (detail.status !== 'cancelled') return null

  const cancelled = cancellationOf(detail)
  const actor = actorName(detail, cancelled?.changedBy)
  const activated = activationOf(detail)
  const date = cancelled ? formatDate(cancelled.changedAt, settings) : ''
  const bs = cancelled ? bsSubOf(cancelled.changedAt, settings) : null
  const priced = billedInvoices(detail.relatedInvoices ?? []).length

  if (!activated && priced === 0) {
    return (
      <div role="status" className={box}>
        {icon(<Ban className="h-4 w-4" />)}
        <div className="min-w-0 text-sm">
          <div className="font-semibold text-[rgb(var(--text-primary))]">
            {t('agreement.page.banner.cancelledDraftTitle', { date })}
            {actor && ` ${t('agreement.page.history.by', { actor })}`}
          </div>
          {cancelled?.reason && <p className="mt-0.5 text-[rgb(var(--text-secondary))]">“{cancelled.reason}”</p>}
          <p className="mt-1.5 text-[rgb(var(--text-secondary))]">{t('agreement.page.banner.cancelledDraftBody')}</p>
        </div>
      </div>
    )
  }

  const days = activated && cancelled ? daysInclusive(activated.changedAt, cancelled.changedAt) : null
  return (
    <div role="status" className={box}>
      {icon(<Ban className="h-4 w-4" />)}
      <div className="min-w-0 text-sm">
        <div className="font-semibold text-[rgb(var(--text-primary))]">
          {t('agreement.page.banner.cancelledTitle', { date })}
          {actor && ` ${t('agreement.page.history.by', { actor })}`}
          {days !== null && `, ${t('agreement.page.banner.afterDays', { count: days })}`}
        </div>
        <div className={cn('text-xs', muted)}>
          {bs && `BS ${bs} · `}
          {cancelled?.reason ? `“${cancelled.reason}”` : t('agreement.page.banner.noReason')}
        </div>
        <ul className="mt-2.5 list-disc space-y-0.5 pl-5 text-[rgb(var(--text-secondary))]">
          {priced > 0 && (
            <li>
              {t('agreement.page.banner.keptInvoices', { count: priced })}
              {totals && totals.outstanding > 0 && ` ${t('agreement.page.banner.stillOwed', { amount: format(totals.outstanding) })}`}
            </li>
          )}
          <li>{t('agreement.page.banner.standardFromNow')}</li>
        </ul>
      </div>
    </div>
  )
}
