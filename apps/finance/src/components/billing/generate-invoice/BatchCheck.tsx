/**
 * Batch — the server's check before anything is written. One sentence for
 * the batch, then only the grades with something to look at (already billed,
 * agreements, nobody to bill, a count that differs from the list), each
 * naming its students. Everything else is one click away.
 */

import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { BatchCheck as BatchCheckData, CheckedStudent, GradeCheck } from './generate-dto'
import { gradeLabelOf } from './labels'
import { CARD, CARD_HEAD, CARD_TITLE } from './styles'

interface BatchCheckProps {
  check: BatchCheckData
  period: string
  /** Nothing to check yet: no students, fee or billing period. */
  waiting: boolean
  loading: boolean
  failed: boolean
  /** The figures are the server's own (per-student lines). */
  fromServer: boolean
  /** Grades the page estimated while the rest are the server's (too large for per-student lines). */
  estimatedGrades?: string[]
  /** Grades none of whose fees is tuition. */
  tuitionMissing: string[]
  format: (amount: number) => string
}

const hasException = (g: GradeCheck) =>
  g.duplicates > 0
  || g.agreementPriced > 0
  || g.agreementBlocked > 0
  || g.noFee > 0
  || g.unchecked > 0
  || g.students.some((s) => s.offRoster || s.alreadyPricedByAgreement || s.feePricedByAgreement)
  || (g.serverCount !== undefined && g.serverCount !== g.rosterCount)

export function BatchCheck({ check, period, waiting, loading, failed, fromServer, estimatedGrades = [], tuitionMissing, format }: BatchCheckProps) {
  const { t } = useTranslation('payments')
  const [showAll, setShowAll] = useState(false)
  const exceptions = check.grades.filter(hasException)
  const quiet = check.grades.filter((g) => !hasException(g))
  const skipped = check.duplicates + check.nothingToBill

  return (
    <section aria-label={t('generateInvoices.batch.check')} className={CARD}>
      <div className={CARD_HEAD}>
        <h2 className={CARD_TITLE}>{t('generateInvoices.batch.check')}</h2>
        {!waiting && !failed && (
          <span
            role="status"
            className={cn(
              'ml-auto inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
              loading
                ? 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]'
                : 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
            )}
          >
            {loading && <Loader2 className="h-3 w-3 animate-spin" />}
            {loading ? t('generateInvoices.batch.checking') : t('generateInvoices.batch.upToDate')}
          </span>
        )}
      </div>

      {waiting ? (
        <p className="px-4 py-5 text-sm text-[rgb(var(--text-tertiary))]">{t('generateInvoices.batch.checkWaiting')}</p>
      ) : (
        <div className={cn(loading && 'opacity-60')}>
          {failed && (
            <p role="alert" className="flex items-start gap-2 border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--state-warning-bg)/0.5)] px-4 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
              {t('generateInvoices.batch.checkFailed')}
            </p>
          )}
          <p className="px-4 py-3.5 text-base text-[rgb(var(--text-primary))]">
            <span className="font-semibold">{t('generateInvoices.batch.sentenceInvoices', { count: check.invoices })}</span>{' '}
            {t('generateInvoices.batch.sentenceFrom', { count: check.students })}
            {skipped > 0 && <> {t('generateInvoices.batch.sentenceSkipping', { count: skipped })}</>}
          </p>

          {tuitionMissing.length > 0 && (
            <p className="flex items-start gap-2 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
              {t('generateInvoices.batch.noTuition', { grades: tuitionMissing.join(', ') })}
            </p>
          )}

          {exceptions.map((g) => (
            <GradeBlock key={g.grade} grade={g} period={period} format={format} exceptionsOnly={!showAll} />
          ))}

          {check.grades.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm text-[rgb(var(--text-tertiary))]">
              {quiet.length > 0 && (
                <span>
                  {t('generateInvoices.batch.quietGrades', {
                    grades: quiet.map((g) => gradeLabelOf(g.grade, t)).join(', '),
                    count: quiet.reduce((n, g) => n + g.invoices, 0),
                  })}
                </span>
              )}
              <button
                type="button"
                aria-expanded={showAll}
                onClick={() => setShowAll((v) => !v)}
                className="ml-auto font-medium text-[rgb(var(--state-success-fg))] hover:underline"
              >
                {showAll ? t('generateInvoices.batch.hideAll') : t('generateInvoices.batch.showAll')}
              </button>
            </div>
          )}
          {showAll && quiet.map((g) => <GradeBlock key={g.grade} grade={g} period={period} format={format} />)}
          {!fromServer && !failed && (
            <p className="border-t border-[rgb(var(--border-primary))] px-4 py-2 text-xs text-[rgb(var(--text-tertiary))]">
              {estimatedGrades.length > 0 && estimatedGrades.length < check.grades.length
                ? t('generateInvoices.batch.estimateSomeNote', { grades: estimatedGrades.join(', ') })
                : t('generateInvoices.batch.estimateNote')}
            </p>
          )}
        </div>
      )}
    </section>
  )
}

function Chip({ tone, children }: { tone: 'warn' | 'info' | 'muted'; children: string }) {
  return (
    <span
      className={cn(
        'whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium',
        tone === 'warn' && 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
        tone === 'info' && 'bg-[rgb(var(--state-info-bg))] text-[rgb(var(--state-info-fg))]',
        tone === 'muted' && 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
      )}
    >
      {children}
    </span>
  )
}

function GradeBlock({
  grade,
  period,
  format,
  exceptionsOnly,
}: {
  grade: GradeCheck
  period: string
  format: (n: number) => string
  exceptionsOnly?: boolean
}) {
  const { t } = useTranslation('payments')
  const label = gradeLabelOf(grade.grade, t)
  const mismatch = grade.serverCount !== undefined && grade.serverCount !== grade.rosterCount
  const reason = (s: CheckedStudent) =>
    s.excluded === 'duplicate'
      ? t('generateInvoices.batch.rowDuplicate')
      : s.excluded === 'agreement_blocked'
        ? t('generateInvoices.batch.rowBlocked')
        : s.excluded === 'no_fee'
          ? t('generateInvoices.batch.rowNoFees')
          : s.excluded === 'unchecked'
            ? t('generateInvoices.batch.rowUnchecked')
            : s.offRoster
              ? t('generateInvoices.batch.rowOffRoster')
              : s.agreement
                ? t('generateInvoices.batch.rowAgreement')
                : null
  const listed = exceptionsOnly ? grade.students.filter((s) => s.excluded || s.agreement || s.offRoster || s.alreadyPricedByAgreement || s.feePricedByAgreement) : grade.students

  return (
    <div className="border-t border-[rgb(var(--border-primary))] px-4 py-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-[rgb(var(--text-primary))]">{label}</span>
        {grade.duplicates > 0 && <Chip tone="warn">{t('generateInvoices.batch.noteDuplicates', { count: grade.duplicates, period })}</Chip>}
        {grade.agreementPriced > 0 && <Chip tone="info">{t('generateInvoices.batch.noteAgreement', { count: grade.agreementPriced })}</Chip>}
        {grade.agreementBlocked > 0 && <Chip tone="warn">{t('generateInvoices.batch.noteBlocked', { count: grade.agreementBlocked })}</Chip>}
        {grade.noFee > 0 && <Chip tone="muted">{t('generateInvoices.batch.noteNoFees', { count: grade.noFee })}</Chip>}
        {grade.unchecked > 0 && <Chip tone="warn">{t('generateInvoices.batch.noteUnchecked', { count: grade.unchecked })}</Chip>}
        <span className="ml-auto text-xs text-[rgb(var(--text-tertiary))]">
          {t('generateInvoices.batch.gradeLine', { invoices: grade.invoices, students: grade.serverCount ?? grade.rosterCount })}{' '}
          <span className="font-mono">{format(grade.total)}</span>
        </span>
      </div>
      {mismatch && (
        <p role="note" className="mt-1 flex items-start gap-1 text-xs text-[rgb(var(--state-warning-fg))]">
          <AlertTriangle className="mt-px h-3 w-3 flex-none" />
          {t('generateInvoices.batch.mismatch', { server: grade.serverCount, roster: grade.rosterCount, grade: label })}
        </p>
      )}
      {grade.duplicates > 0 && !grade.duplicatesNamed && (
        <p className="mt-1 text-xs text-[rgb(var(--state-warning-fg))]">{t('generateInvoices.batch.duplicatesUnnamed', { count: grade.duplicates })}</p>
      )}
      {listed.length > 0 && (
        <ul className={cn('mt-2 space-y-1', !exceptionsOnly && 'max-h-72 overflow-y-auto')}>
          {listed.map((s) => {
            const why = reason(s)
            return (
              <li key={s.studentId} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
                <span className="min-w-48 flex-1 text-[rgb(var(--text-primary))]">{s.studentName || t('generateInvoices.batch.unnamedStudent')}</span>
                {why && <span className="text-xs text-[rgb(var(--text-tertiary))]">{why}</span>}
                {s.billedOn && (
                  <Link to="/invoices/$invoiceId" params={{ invoiceId: s.billedOn.invoiceId }} className="font-mono text-xs text-[rgb(var(--state-success-fg))] hover:underline">
                    {s.billedOn.invoiceNumber}
                  </Link>
                )}
                <span className="w-28 text-right font-mono text-xs tabular-nums">{s.excluded ? '—' : format(s.total)}</span>
                {s.alreadyPricedByAgreement && (
                  <p role="status" className="w-full rounded-lg bg-[rgb(var(--state-info-bg))] px-3 py-1.5 text-xs text-[rgb(var(--state-info-fg))]">
                    {t('agreement.alreadyPricedNotice')}
                  </p>
                )}
                {s.feePricedByAgreement && (
                  <p role="alert" className="w-full rounded-lg bg-[rgb(var(--state-danger-bg))] px-3 py-1.5 text-xs text-[rgb(var(--state-danger-fg))]">
                    {t('agreement.feePricedByAgreementInvoice', { invoice: s.feePricedByAgreement.invoiceNumber ?? '' })}
                    {s.feePricedByAgreement.invoiceId && (
                      <>
                        {' '}
                        <Link to="/invoices/$invoiceId" params={{ invoiceId: s.feePricedByAgreement.invoiceId }} className="font-medium underline underline-offset-2">
                          {t('agreement.viewExistingInvoice')}
                        </Link>
                      </>
                    )}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
