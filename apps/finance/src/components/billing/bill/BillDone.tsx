/** What was made: each label's invoices, what was issued, and anything that did not go through. */
import { CheckCircle2, AlertTriangle } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import type { RunOutcome } from './bill-run'

export function BillDone({ outcome, issue, onOpen, onOpenOne, onAnother, onIssueRest, issuing }: { outcome: RunOutcome; issue: boolean; onOpen: () => void; onOpenOne: (invoiceId: string) => void; onAnother: () => void; onIssueRest?: () => void; issuing?: boolean }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.done.${key}`, o)
  const created = outcome.labels.reduce((n, l) => n + l.created, 0)
  const ids = outcome.labels.flatMap((l) => l.invoiceIds)
  // Only what was issued is called issued: a draft that stayed a draft was sent to nobody.
  const nothing = issue && outcome.issued === 0
  const ok = !nothing && !outcome.error && outcome.issueFailed.length === 0 && outcome.labels.every((l) => l.failed === 0)
  return (
    <section aria-live="polite" className="mx-auto flex max-w-2xl flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] p-6">
      <h2 className="flex items-center gap-2 text-xl font-bold text-[rgb(var(--text-primary))]">
        {ok ? <CheckCircle2 className="h-5 w-5 text-[rgb(var(--state-success-fg))]" aria-hidden="true" /> : <AlertTriangle className="h-5 w-5 text-[rgb(var(--state-warning-fg))]" aria-hidden="true" />}
        {nothing ? k('noneIssued') : issue ? k('issuedTitle', { count: outcome.issued }) : k('draftsTitle', { count: created })}
      </h2>
      <ul className="flex flex-col gap-1 text-sm text-[rgb(var(--text-primary))]">
        {outcome.labels.map((l) => (
          <li key={l.label} className="flex justify-between gap-3 border-t border-[rgb(var(--border-primary)/0.35)] pt-1.5">
            <b>{l.label}</b>
            <span className="text-[rgb(var(--text-secondary))]">
              {k('line', { created: l.created, skipped: l.skipped })}
              {l.failed > 0 && ` · ${k('failed', { count: l.failed })}`}
            </span>
          </li>
        ))}
      </ul>
      {outcome.error && <p role="alert" className="rounded-xl bg-[rgb(var(--state-danger-bg)/0.2)] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]">{k(created > 0 ? 'stopped' : 'stoppedNone', { label: outcome.error.label, message: outcome.error.message.replace(/[.।]+$/, '') })}</p>}
      {outcome.issueFailed.length > 0 && <p role="alert" className="rounded-xl bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-sm text-[rgb(var(--state-warning-fg))]">{k('notIssued', { count: outcome.issueFailed.length })}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {onIssueRest && outcome.issueFailed.length > 0 && (
          <Button onClick={onIssueRest} disabled={issuing}>
            {k('issueRest', { count: outcome.issueFailed.length })}
          </Button>
        )}
        <Button variant="secondary" onClick={onAnother}>
          {k('another')}
        </Button>
        {ids.length === 1 ? (
          <Button variant={onIssueRest && outcome.issueFailed.length > 0 ? 'secondary' : 'primary'} onClick={() => onOpenOne(ids[0]!)}>{k('openOne')}</Button>
        ) : (
          <Button variant={onIssueRest && outcome.issueFailed.length > 0 ? 'secondary' : 'primary'} onClick={onOpen}>{k('open')}</Button>
        )}
      </div>
    </section>
  )
}
