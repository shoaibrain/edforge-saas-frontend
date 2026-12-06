/**
 * The year's drafts, above the list while it shows drafts: how many and what
 * they add up to (the server's count), how old they are (from the drafts on
 * the page, only once every one is loaded), and Cancel old drafts for
 * someone who may edit billing.
 */
import { useId, useMemo, useState } from 'react'
import { PencilLine } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import { usePermission } from '@edforge/abac'
import { useDashboardSummary } from '@edforge/finance-services'
import type { Invoice } from '@edforge/types'
import { CancelOldDraftsDialog } from './CancelOldDraftsDialog'
import { DRAFT_AGE_CHOICES, draftAges } from './invoice-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface DraftsTrayProps {
  schoolId: string
  /** The year's name, as the server filters by it. */
  yearName: string
  /** The year as captions show it. */
  yearLabel: string
  /** Every draft of the year, or null while some are not loaded: their ages are then left out. */
  invoices: readonly Pick<Invoice, 'status' | 'createdAt'>[] | null
  schoolToday: string
  timeZone: string | undefined
  money: (amount: number) => string
}

export function DraftsTray({ schoolId, yearName, yearLabel, invoices, schoolToday, timeZone, money }: DraftsTrayProps) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`draftsTray.${key}`, vals(o))
  const titleId = useId()
  const summary = useDashboardSummary(schoolId, { academicYear: yearName }, { enabled: !!yearName })
  const canCancel = usePermission('edit', 'billing', schoolId)
  const [cancelling, setCancelling] = useState(false)
  const ages = useMemo(() => (invoices ? draftAges(invoices, schoolToday, timeZone) : null), [invoices, schoolToday, timeZone])

  const drafts = summary.data?.draftTotals
  const some = !!drafts && drafts.count > 0
  const facts = some
    ? [k('worth', { amount: money(drafts.amount) }), ...(!ages || ages.oldestDays === null ? [] : [ages.oldestDays === 0 ? k('oldestToday') : k('oldest', { count: ages.oldestDays })])]
    : []

  return (
    <section aria-labelledby={titleId} className="flex flex-wrap items-center gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))] px-5 py-4">
      <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]">
        <PencilLine className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h2 id={titleId} className="text-sm font-semibold text-[rgb(var(--text-primary))]">
          {summary.isError ? k('failed') : !drafts ? <span role="status">{k('loading')}</span> : some ? k('count', { count: drafts.count, year: yearLabel }) : k('none', { year: yearLabel })}
        </h2>
        {summary.isError && (
          <button type="button" className="self-start text-sm font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={() => void summary.refetch()}>
            {k('retry')}
          </button>
        )}
        {some && <p className="text-sm text-[rgb(var(--text-secondary))]">{facts.join(' · ')}</p>}
        {some && ages && (
          <ul aria-label={k('agesLabel')} className="flex flex-wrap gap-2">
            {DRAFT_AGE_CHOICES.map((days) => (
              <li key={days} className="rounded-full bg-[rgb(var(--crayon-blue-soft))] px-2.5 py-0.5 text-xs text-[rgb(var(--crayon-blue-ink))]">
                {k('atLeast', { days, count: ages.atLeast[days] })}
              </li>
            ))}
          </ul>
        )}
        {summary.data?.truncated && <p className="text-xs text-[rgb(var(--text-tertiary))]">{k('partial')}</p>}
      </div>
      {canCancel && drafts?.count !== 0 && (
        <Button variant="outline" onClick={() => setCancelling(true)}>
          {k('cancelOld')}
        </Button>
      )}
      {cancelling && <CancelOldDraftsDialog schoolId={schoolId} yearName={yearName} yearLabel={yearLabel} onClose={() => setCancelling(false)} />}
    </section>
  )
}
