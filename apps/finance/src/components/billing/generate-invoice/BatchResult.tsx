/**
 * Batch — what the run created, and the next step: issue the drafts.
 *
 * Issuing needs the ids of the drafts. A batch that ran in the request
 * returns them; one that ran in the background does not (yet), and its
 * drafts are issued from the invoice list.
 */

import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { toast } from 'sonner'
import { AlertCircle, Check, Loader2, RotateCcw, Send } from 'lucide-react'
import { Avatar, Button, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useIssueInvoicesInChunks, type BulkSkippedStudent } from '@edforge/finance-services'
import { CARD, CARD_HEAD, CARD_TITLE } from './styles'
import { avatarUrl } from '@edforge/ui/avatar'

export interface BatchOutcome {
  created: number
  skipped: number
  failed: number
  failures: Array<{ studentId: string; reason: string }>
  /** The drafts created, when the server reported them. */
  invoiceIds?: string[]
  /** Who was left out and why, when the server reported it. */
  skippedStudents?: BulkSkippedStudent[]
}

const SKIP_REASON_KEYS: Record<BulkSkippedStudent['reason'], string> = {
  duplicate: 'generateInvoices.result.reasonDuplicate',
  zero_total: 'generateInvoices.result.reasonZero',
  agreement_blocked: 'generateInvoices.result.reasonAgreement',
  no_applicable_fees: 'generateInvoices.result.reasonNoFees',
}

interface BatchResultProps {
  schoolId: string
  outcome: BatchOutcome
  /** What the drafts add up to, when the check's figures describe this run. */
  totalBilled?: number
  period: string
  academicYear: string
  dueLabel: string
  nameOf: (studentId: string) => string | undefined
  onRetryFailed: (studentIds: string[]) => void
  retryPending: boolean
  onStartAnother: () => void
  format: (amount: number) => string
}

export function BatchResult(props: BatchResultProps) {
  const { t } = useTranslation('payments')
  const { outcome } = props
  const issue = useIssueInvoicesInChunks(props.schoolId)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [issued, setIssued] = useState(0)
  // What still needs issuing: every draft at first, then whatever a run left.
  const [pending, setPending] = useState<string[]>(outcome.invoiceIds ?? [])
  const [ran, setRan] = useState(false)
  const allIds = outcome.invoiceIds ?? []
  // A failure that names no student (the server's plain-text errors) can't be retried by id.
  const retryable = outcome.failures.map((f) => f.studentId).filter(Boolean)

  const issueAll = () => {
    setProgress({ done: 0, total: pending.length })
    issue.mutate(
      { invoiceIds: pending, onProgress: (done, total) => setProgress({ done, total }) },
      {
        onSuccess: (result) => {
          setRan(true)
          setIssued((n) => n + result.issued)
          setPending(result.failedIds)
          if (result.failedIds.length === 0) toast.success(t('generateInvoices.result.issued', { count: issued + result.issued }))
          else toast.warning(t('generateInvoices.result.issuedSome', { issued: issued + result.issued, failed: result.failedIds.length }))
        },
        onError: () => toast.error(t('generateInvoices.result.issueFailed')),
        onSettled: () => setProgress(null),
      },
    )
  }

  return (
    <div className="space-y-4">
      <div role="status" className="flex flex-wrap items-center gap-4 rounded-2xl border border-[rgb(var(--state-success-border)/0.5)] bg-[rgb(var(--state-success-bg))] p-5">
        <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]">
          <Check className="h-5 w-5" />
        </span>
        <span className="min-w-64 flex-1">
          <span className="block text-xl font-bold text-[rgb(var(--state-success-fg))]">
            {t('generateInvoices.result.title', { count: outcome.created })}
          </span>
          <span className="mt-0.5 block text-sm text-[rgb(var(--text-secondary))]">
            {t('generateInvoices.result.subtitle', { period: props.period, year: props.academicYear, due: props.dueLabel })}
          </span>
        </span>
      </div>

      <section aria-label={t('generateInvoices.result.batchRegion')} className={cn(CARD, 'grid grid-cols-2 lg:grid-cols-4')}>
        <Figure label={t('generateInvoices.result.created')} value={String(outcome.created)} />
        <Figure label={t('generateInvoices.result.skipped')} value={String(outcome.skipped)} sub={t('generateInvoices.result.skippedSub')} warn={outcome.skipped > 0} />
        <Figure
          label={t('generateInvoices.result.failed')}
          value={String(outcome.failed)}
          sub={outcome.failed > 0 ? t('generateInvoices.result.failedSub') : t('generateInvoices.result.nothingFailed')}
          danger={outcome.failed > 0}
        />
        <Figure
          label={t('generateInvoices.result.total')}
          value={props.totalBilled !== undefined ? props.format(props.totalBilled) : '—'}
          sub={props.totalBilled !== undefined ? t('generateInvoices.result.totalSub') : t('generateInvoices.result.totalUnknown')}
          mono
        />
      </section>

      <section className={CARD}>
        <div className={CARD_HEAD}>
          <Send className="h-4 w-4" />
          <h2 className={CARD_TITLE}>{t('generateInvoices.result.issueTitle')}</h2>
        </div>
        <div className="space-y-3.5 p-4">
          <p className="max-w-3xl text-sm text-[rgb(var(--text-secondary))]">
            {ran
              ? pending.length === 0
                ? t('generateInvoices.result.issued', { count: issued })
                : t('generateInvoices.result.issuedSome', { issued, failed: pending.length })
              : allIds.length > 0
                ? t('generateInvoices.result.issueBody')
                : t('generateInvoices.result.issueUnavailable')}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {pending.length > 0 && (
              <Button className="h-11 px-5" onClick={issueAll} disabled={issue.isPending}>
                {issue.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                {progress && issue.isPending
                  ? t('generateInvoices.result.issuing', { done: progress.done, total: progress.total })
                  : ran
                    ? t('generateInvoices.result.issueRemaining', { count: pending.length })
                    : t('generateInvoices.result.issueAll', { count: pending.length })}
              </Button>
            )}
            <Link
              to="/invoices"
              search={{ status: 'draft' }}
              className="inline-flex h-11 items-center rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-4 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-secondary))]"
            >
              {t('generateInvoices.result.reviewDrafts')}
            </Link>
            <Button variant="ghost" className="h-11" onClick={props.onStartAnother}>
              {t('generateInvoices.result.another')}
            </Button>
          </div>
        </div>
      </section>

      {(outcome.skippedStudents?.length ?? 0) > 0 && (
        <section className={CARD}>
          <div className={CARD_HEAD}>
            <AlertCircle className="h-4 w-4 text-[rgb(var(--state-warning-fg))]" />
            <h2 className={CARD_TITLE}>{t('generateInvoices.result.skipped')}</h2>
            <span className="rounded-full bg-[rgb(var(--state-warning-bg))] px-2 py-0.5 text-xs font-medium text-[rgb(var(--state-warning-fg))]">
              {outcome.skippedStudents?.length}
            </span>
          </div>
          <ul>
            {outcome.skippedStudents?.map((skip, i) => {
              const name = props.nameOf(skip.studentId) ?? t('generateInvoices.result.unknownStudent')
              return (
                <li key={`${skip.studentId}-${i}`} className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-b border-[rgb(var(--border-primary))] px-4 py-3 text-sm last:border-b-0">
                  <Avatar name={name} src={avatarUrl('student', skip.studentId)} size="sm" />
                  <span className="min-w-48 flex-1 font-medium text-[rgb(var(--text-primary))]">{name}</span>
                  <span className="text-[rgb(var(--text-tertiary))]">{t(SKIP_REASON_KEYS[skip.reason] ?? 'generateInvoices.result.skipped')}</span>
                  {skip.invoiceId && (
                    <Link
                      to="/invoices/$invoiceId"
                      params={{ invoiceId: skip.invoiceId }}
                      className="font-medium text-[rgb(var(--state-success-fg))] hover:underline"
                    >
                      {t('generateInvoices.result.viewInvoice')}
                    </Link>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {outcome.failures.length > 0 && (
        <section className={CARD}>
          <div className={CARD_HEAD}>
            <AlertCircle className="h-4 w-4 text-[rgb(var(--state-danger-fg))]" />
            <h2 className={CARD_TITLE}>{t('generateInvoices.result.failuresTitle')}</h2>
            {retryable.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                className="ml-auto"
                onClick={() => props.onRetryFailed(retryable)}
                disabled={props.retryPending}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                {t('generateInvoices.result.retryFailed', { count: retryable.length })}
              </Button>
            )}
          </div>
          <ul>
            {outcome.failures.map((failure, i) => {
              const name = props.nameOf(failure.studentId) ?? t('generateInvoices.result.unknownStudent')
              return (
                <li key={`${failure.studentId}-${i}`} className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-b border-[rgb(var(--border-primary))] px-4 py-3 text-sm last:border-b-0">
                  <Avatar name={name} src={avatarUrl('student', failure.studentId)} size="sm" />
                  <span className="min-w-48 flex-1 font-medium text-[rgb(var(--text-primary))]">{name}</span>
                  <span className="text-[rgb(var(--text-tertiary))]">{failure.reason}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}

function Figure({
  label,
  value,
  sub,
  warn,
  danger,
  mono,
}: {
  label: string
  value: string
  sub?: string
  warn?: boolean
  danger?: boolean
  mono?: boolean
}) {
  return (
    <div className="border-r border-[rgb(var(--border-primary))] px-4 py-4 last:border-r-0">
      <span className="block text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{label}</span>
      <span
        className={cn(
          'mt-1 block font-bold tabular-nums',
          mono ? 'font-mono text-lg' : 'text-2xl',
          warn && 'text-[rgb(var(--state-warning-fg))]',
          danger && 'text-[rgb(var(--state-danger-fg))]',
          !warn && !danger && 'text-[rgb(var(--text-primary))]',
        )}
      >
        {value}
      </span>
      {sub && <span className="mt-0.5 block text-xs text-[rgb(var(--text-tertiary))]">{sub}</span>}
    </div>
  )
}
