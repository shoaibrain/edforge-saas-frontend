/**
 * Bill students' due date (in step 2, For) and the bar at the foot: how many
 * invoices and their total, why it can't issue yet, Keep as draft and Issue N.
 * The bar is glass and stays pinned; the due date sits in the page, so the bar
 * never covers a third of a phone screen.
 */
import { useTranslation } from '@edforge/i18n'
import { Button, Select, Switch, cn, useIsPhone } from '@edforge/ui'
import type { DuePreset } from '../../../lib/finance'

export interface BillDueProps {
  /** The date each preset makes, in words ("16 Poush 2083"). */
  dates: Record<DuePreset, string>
  dueAd: string
  preset: DuePreset
  onPreset: (p: DuePreset) => void
  monthName: string
  showEarlier: boolean
  onShowEarlier: (on: boolean) => void
}

/** The due date, a select of the usual choices that names the date each makes; then the earlier-balance switch. Sits beside Month in step 2. */
export function BillDue(p: BillDueProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.dock.${key}`, o)
  const presets: { id: DuePreset; label: string }[] = [
    { id: 'in15', label: k('in15') },
    { id: 'in30', label: k('in30') },
    { id: 'monthEnd', label: k('monthEnd', { month: p.monthName }) },
  ]
  return (
    <>
      <div data-testid="bill-due" className="min-w-0">
        <Select
          label={k('dueDate')}
          options={presets.map((o) => ({ value: o.id, label: o.label, description: p.dates[o.id] }))}
          value={p.preset}
          onChange={(v) => v && p.onPreset(v as DuePreset)}
        />
        <p className="mt-1 text-sm tabular-nums text-[rgb(var(--text-secondary))]">
          <b className="font-medium text-[rgb(var(--text-primary))]">{p.dates[p.preset]}</b> {p.dueAd}
        </p>
      </div>
      <div className="col-span-full">
        <Switch checked={p.showEarlier} onChange={p.onShowEarlier} label={k('earlier')} size="sm" />
      </div>
    </>
  )
}

export interface BillDockProps {
  total: string
  sub: string
  draftLabel: string
  issueLabel: string
  /** Why the actions can't run yet; shown, never a dead button. */
  blocked: string | null
  /** What the run is doing while it runs ("Issuing 4 invoices"); the actions wait meanwhile. */
  busy: string | null
  onDraft: () => void
  onIssue: () => void
}

export function BillDock(p: BillDockProps) {
  const phone = useIsPhone()
  const note = p.busy ?? p.blocked ?? p.sub
  return (
    <div
      data-testid="bill-dock"
      className={cn(
        'ef-glass sticky z-20 flex items-center gap-3 rounded-2xl',
        phone ? 'bottom-[calc(0.5rem+var(--content-safe-bottom))] flex-col items-stretch p-3' : 'bottom-4 flex-wrap py-3 pl-5 pr-3',
      )}
    >
      <p data-testid="bill-dock-note" role="status" className={cn('min-w-0 flex-1 text-sm tabular-nums', p.blocked && !p.busy ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]')}>
        <b className="font-semibold text-[rgb(var(--text-primary))]">{p.total}</b>
        {' · '}
        {note}
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={p.onDraft} disabled={!!p.busy} aria-describedby={p.blocked ? 'bill-blocked' : undefined} className={phone ? 'flex-1' : undefined}>
          {p.draftLabel}
        </Button>
        <Button onClick={p.onIssue} disabled={!!p.busy} aria-describedby={p.blocked ? 'bill-blocked' : undefined} className={phone ? 'flex-1' : undefined}>
          {p.issueLabel}
        </Button>
      </div>
      {p.blocked && (
        <span id="bill-blocked" className="sr-only">
          {p.blocked}
        </span>
      )}
    </div>
  )
}
