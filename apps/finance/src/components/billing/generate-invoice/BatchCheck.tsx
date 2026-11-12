/**
 * Batch — the server's check of the batch before anything is written: how
 * many invoices it will create, who it skips and why, and the total per
 * grade. Each grade's row opens to its students.
 */

import { Fragment, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, ChevronDown, ChevronUp, Loader2 } from 'lucide-react'
import { Avatar, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { BatchCheck as BatchCheckData, CheckedStudent, GradeCheck } from './generate-dto'
import { gradeLabelOf } from './labels'
import { CARD, CARD_HEAD, CARD_TITLE, CELL, HEAD, MONEY, STEP_BADGE } from './styles'

const STUDENTS_SHOWN = 25

interface BatchCheckProps {
  check: BatchCheckData
  period: string
  /** Nothing to check yet: no students, fee or billing period. */
  waiting: boolean
  loading: boolean
  failed: boolean
  format: (amount: number) => string
}

export function BatchCheck({ check, period, waiting, loading, failed, format }: BatchCheckProps) {
  const { t } = useTranslation('payments')
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const toggle = (grade: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(grade)) next.delete(grade)
      else next.add(grade)
      return next
    })

  return (
    <section aria-label={t('generateInvoices.batch.check')} className={CARD}>
      <div className={CARD_HEAD}>
        <span className={STEP_BADGE}>3</span>
        <h2 className={CARD_TITLE}>{t('generateInvoices.batch.check')}</h2>
        {!waiting && <span className="text-sm">{t('generateInvoices.batch.checkIntro', { period })}</span>}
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
        <p className="px-4 py-6 text-sm text-[rgb(var(--text-tertiary))]">{t('generateInvoices.batch.checkWaiting')}</p>
      ) : (
        <>
          {failed && (
            <p role="alert" className="flex items-start gap-2 border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--state-warning-bg)/0.5)] px-4 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
              {t('generateInvoices.batch.checkFailed')}
            </p>
          )}
          <div className="grid grid-cols-2 border-b border-[rgb(var(--border-primary))] lg:grid-cols-4">
            <Metric label={t('generateInvoices.batch.metricInvoices')} value={check.invoices} sub={t('generateInvoices.batch.metricInvoicesSub', { count: check.students })} />
            <Metric label={t('generateInvoices.batch.metricDuplicates')} value={check.duplicates} sub={t('generateInvoices.batch.metricDuplicatesSub', { period })} warn={check.duplicates > 0} />
            <Metric label={t('generateInvoices.batch.metricAgreement')} value={check.agreementPriced} sub={t('generateInvoices.batch.metricAgreementSub')} />
            <Metric label={t('generateInvoices.batch.metricNothing')} value={check.nothingToBill} sub={t('generateInvoices.batch.metricNothingSub')} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-max border-collapse text-sm">
              <thead>
                <tr>
                  <th className={HEAD}>{t('generateInvoices.batch.colGrade')}</th>
                  <th className={cn(HEAD, 'text-right')}>{t('generateInvoices.batch.colStudents')}</th>
                  <th className={cn(HEAD, 'text-right')}>{t('generateInvoices.batch.colInvoices')}</th>
                  <th className={HEAD}>{t('generateInvoices.batch.colNotes')}</th>
                  <th className={cn(HEAD, 'text-right')}>{t('generateInvoices.batch.colTotal')}</th>
                  <th className={cn(HEAD, 'w-10')}>
                    <span className="sr-only">{t('generateInvoices.batch.colGrade')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {check.grades.map((grade) => {
                  const label = gradeLabelOf(grade.grade, t)
                  const isOpen = open.has(grade.grade)
                  return (
                    <Fragment key={grade.grade}>
                      <tr>
                        <td className={cn(CELL, 'font-medium text-[rgb(var(--text-primary))]')}>{label}</td>
                        <td className={cn(CELL, MONEY, 'text-right')}>{grade.rosterCount}</td>
                        <td className={cn(CELL, MONEY, 'text-right font-semibold')}>{grade.invoices}</td>
                        <td className={CELL}>
                          <GradeNotes grade={grade} label={label} format={format} />
                        </td>
                        <td className={cn(CELL, MONEY, 'text-right font-semibold text-[rgb(var(--text-primary))]')}>{format(grade.total)}</td>
                        <td className={CELL}>
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            aria-label={t(isOpen ? 'generateInvoices.batch.hideStudents' : 'generateInvoices.batch.showStudents', { grade: label })}
                            onClick={() => toggle(grade.grade)}
                            className="grid h-7 w-7 place-items-center rounded-md text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-secondary))]"
                          >
                            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </button>
                        </td>
                      </tr>
                      {isOpen && <GradeStudents grade={grade} format={format} />}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

function Metric({ label, value, sub, warn }: { label: string; value: number; sub: string; warn?: boolean }) {
  return (
    <div className="border-r border-[rgb(var(--border-primary))] px-4 py-3 last:border-r-0">
      <span className="block text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{label}</span>
      <span className={cn('mt-1 block text-2xl font-bold tabular-nums', warn ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-primary))]')}>
        {value}
      </span>
      <span className="mt-0.5 block text-xs text-[rgb(var(--text-tertiary))]">{sub}</span>
    </div>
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

function GradeNotes({ grade, label, format }: { grade: GradeCheck; label: string; format: (n: number) => string }) {
  const { t } = useTranslation('payments')
  const chips: Array<[tone: 'warn' | 'info' | 'muted', text: string]> = []
  if (grade.duplicates > 0) chips.push(['warn', t('generateInvoices.batch.noteDuplicates', { count: grade.duplicates })])
  if (grade.agreementPriced > 0) chips.push(['info', t('generateInvoices.batch.noteAgreement', { count: grade.agreementPriced })])
  if (grade.agreementBlocked > 0) chips.push(['warn', t('generateInvoices.batch.noteBlocked', { count: grade.agreementBlocked })])
  if (grade.noFee > 0) chips.push(['muted', t('generateInvoices.batch.noteNoFees', { count: grade.noFee })])
  if (grade.zeroTotal > 0) chips.push(['muted', t('generateInvoices.batch.noteZero', { count: grade.zeroTotal })])
  const mismatch = grade.serverCount !== undefined && grade.serverCount !== grade.rosterCount

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {chips.length === 0 && grade.eachAmount !== undefined && (
        <span className="text-xs text-[rgb(var(--text-tertiary))]">
          {t('generateInvoices.batch.eachAmount', { amount: format(grade.eachAmount) })}
        </span>
      )}
      {chips.map(([tone, text]) => (
        <Chip key={text} tone={tone}>{text}</Chip>
      ))}
      {mismatch && (
        <span role="note" className="flex items-start gap-1 text-xs text-[rgb(var(--state-warning-fg))]">
          <AlertTriangle className="mt-px h-3 w-3 flex-none" />
          {t('generateInvoices.batch.mismatch', { server: grade.serverCount, roster: grade.rosterCount, grade: label })}
        </span>
      )}
    </span>
  )
}

function GradeStudents({ grade, format }: { grade: GradeCheck; format: (n: number) => string }) {
  const { t } = useTranslation('payments')
  const shown = grade.students.slice(0, STUDENTS_SHOWN)
  const reason = (s: CheckedStudent) =>
    s.excluded === 'agreement_blocked'
      ? t('generateInvoices.batch.rowBlocked')
      : s.excluded === 'duplicate'
        ? t('generateInvoices.batch.rowDuplicate')
        : s.excluded === 'no_fee'
        ? t('generateInvoices.batch.rowNoFees')
        : s.excluded === 'zero_total'
          ? t('generateInvoices.batch.rowZero')
          : null
  return (
    <>
      {grade.duplicates > 0 && !grade.duplicatesNamed && (
        <tr>
          <td colSpan={6} className={cn(CELL, 'bg-[rgb(var(--state-warning-bg)/0.35)] pl-8 text-xs text-[rgb(var(--state-warning-fg))]')}>
            {t('generateInvoices.batch.duplicatesUnnamed', { count: grade.duplicates })}
          </td>
        </tr>
      )}
      {shown.map((s) => {
        const why = reason(s)
        return (
          <tr key={s.studentId} className="bg-[rgb(var(--background-secondary)/0.5)]">
            <td className={cn(CELL, 'pl-8')}>
              <span className="flex items-center gap-2">
                <Avatar name={s.studentName} size="xs" />
                <span className={cn('truncate', why ? 'text-[rgb(var(--text-tertiary))]' : 'text-[rgb(var(--text-primary))]')}>
                  {s.studentName}
                </span>
              </span>
            </td>
            <td className={CELL} />
            <td className={cn(CELL, 'text-right text-xs')}>
              {why ? <span className="text-[rgb(var(--state-warning-fg))]">{why}</span> : null}
            </td>
            <td className={cn(CELL, 'text-xs text-[rgb(var(--text-tertiary))]')}>
              {s.billedOn ? (
                <Link
                  to="/invoices/$invoiceId"
                  params={{ invoiceId: s.billedOn.invoiceId }}
                  className="font-mono text-[rgb(var(--state-success-fg))] hover:underline"
                >
                  {s.billedOn.invoiceNumber}
                </Link>
              ) : (
                <span className="flex flex-wrap items-center gap-1.5">
                  {t('generateInvoices.batch.studentFees', { count: s.lines.filter((l) => !l.isSuppressed).length })}
                  {s.agreement && !s.excluded && <Chip tone="info">{t('generateInvoices.batch.rowAgreement')}</Chip>}
                </span>
              )}
            </td>
            <td className={cn(CELL, MONEY, 'text-right')}>{why ? '—' : format(s.total)}</td>
            <td className={CELL} />
          </tr>
        )
      })}
      {grade.students.length > shown.length && (
        <tr className="bg-[rgb(var(--background-secondary)/0.5)]">
          <td colSpan={6} className={cn(CELL, 'pl-8 text-xs text-[rgb(var(--text-tertiary))]')}>
            {t('generateInvoices.batch.moreStudents', { count: grade.students.length - shown.length })}
          </td>
        </tr>
      )}
    </>
  )
}
