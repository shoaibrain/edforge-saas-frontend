/** What was made: each label's invoices, what was issued, and anything that did not go through. */
import { AlertTriangle, Check } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import type { RunOutcome } from './bill-run'

export function BillDone({ outcome, issue, onOpen, onOpenOne, onAnother }: { outcome: RunOutcome; issue: boolean; onOpen: () => void; onOpenOne: (invoiceId: string) => void; onAnother: () => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.done.${key}`, o)
  const created = outcome.labels.reduce((n, l) => n + l.created, 0)
  const ids = outcome.labels.flatMap((l) => l.invoiceIds)
  // The headline counts only what happened: issued invoices when issuing, drafts made otherwise.
  const count = issue ? outcome.issued : created
  const ok = count > 0 && !outcome.error && !outcome.issueError && outcome.issueFailed.length === 0 && outcome.labels.every((l) => l.failed === 0)
  const title = issue && outcome.issueError ? k('issueUnknownTitle') : count === 0 ? (issue ? k('noneIssued') : k('noneDrafted')) : issue ? k('issuedTitle', { count }) : k('draftsTitle', { count })
  return (
    <section aria-live="polite" className="mx-auto my-6 flex max-w-xl flex-col items-center gap-4 text-center">
      <span className={ok ? 'grid h-16 w-16 place-items-center rounded-full bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]' : 'grid h-16 w-16 place-items-center rounded-full bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]'}>
        {ok ? <Check className="h-10 w-10" strokeWidth={2} aria-hidden="true" /> : <AlertTriangle className="h-9 w-9" aria-hidden="true" />}
      </span>
      <h2 className="text-2xl font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
      <ul className="flex w-full flex-col text-left text-sm text-[rgb(var(--text-primary))]">
        {outcome.labels.map((l) => (
          <li key={l.label} className="flex justify-between gap-3 border-t border-[rgb(var(--separator))] py-2 first:border-t-0">
            <b className="font-medium">{l.label}</b>
            <span className="text-[rgb(var(--text-secondary))]">
              {k('line', { created: l.created, skipped: l.skipped })}
              {l.failed > 0 && ` · ${k('failed', { count: l.failed })}`}
            </span>
          </li>
        ))}
      </ul>
      {outcome.error && <p role="alert" className="w-full text-left text-sm text-[rgb(var(--state-danger-fg))]">{k('stopped', { label: outcome.error.label, message: outcome.error.message })}</p>}
      {outcome.issueError && <p role="alert" className="w-full text-left text-sm text-[rgb(var(--state-warning-fg))]">{k('issueStopped', { message: outcome.issueError })}</p>}
      {outcome.issueFailed.length > 0 && <p role="alert" className="w-full text-left text-sm text-[rgb(var(--state-warning-fg))]">{k('notIssued', { count: outcome.issueFailed.length })}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        {ids.length === 1 ? <Button onClick={() => onOpenOne(ids[0]!)}>{k('openOne')}</Button> : <Button onClick={onOpen}>{k('open')}</Button>}
        <Button variant="secondary" onClick={onAnother}>
          {k('another')}
        </Button>
      </div>
    </section>
  )
}
