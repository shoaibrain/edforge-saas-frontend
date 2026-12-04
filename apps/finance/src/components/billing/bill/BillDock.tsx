/** The bar at the foot of Bill students: when it falls due, the earlier balance, the total, and Keep as draft or Issue. */
import { useTranslation } from '@edforge/i18n'
import { Button, Switch, cn } from '@edforge/ui'
import type { DuePreset } from '../../../lib/finance'

export interface BillDockProps {
  due: string
  dueAd: string
  preset: DuePreset
  onPreset: (p: DuePreset) => void
  monthName: string
  showEarlier: boolean
  onShowEarlier: (on: boolean) => void
  total: string
  sub: string
  draftLabel: string
  issueLabel: string
  /** Why the actions can't run yet; shown, never a dead button. */
  blocked: string | null
  busy: boolean
  onDraft: () => void
  onIssue: () => void
}

export function BillDock(p: BillDockProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.dock.${key}`, o)
  const presets: { id: DuePreset; label: string }[] = [
    { id: 'in15', label: k('in15') },
    { id: 'in30', label: k('in30') },
    { id: 'monthEnd', label: k('monthEnd', { month: p.monthName }) },
  ]
  return (
    <div className="sticky bottom-0 z-20 -mx-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-primary))] px-6 py-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        <p className="whitespace-nowrap text-sm">
          <span className="mr-2 text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{k('due')}</span>
          <b className="text-[rgb(var(--text-primary))]">{p.due}</b> <span className="text-[rgb(var(--text-secondary))]">{p.dueAd}</span>
        </p>
        <div role="radiogroup" aria-label={k('due')} className="flex max-w-full flex-wrap rounded-xl bg-[rgb(var(--crayon-teal-soft)/0.5)] p-1">
          {presets.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={p.preset === o.id}
              onClick={() => p.onPreset(o.id)}
              className={cn('whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm', p.preset === o.id ? 'bg-[rgb(var(--background-primary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'text-[rgb(var(--text-secondary))]')}
            >
              {o.label}
            </button>
          ))}
        </div>
        <Switch checked={p.showEarlier} onChange={p.onShowEarlier} label={k('earlier')} size="sm" />
      </div>
      <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-3">
        <div className="min-w-0 max-w-sm flex-1 text-right text-sm">
          <p className="font-bold tabular-nums text-[rgb(var(--text-primary))]">{p.total}</p>
          <p className={cn('truncate', p.blocked ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]')} title={p.blocked ?? p.sub}>
            {p.blocked ?? p.sub}
          </p>
        </div>
        <Button variant="secondary" onClick={p.onDraft} disabled={p.busy} aria-describedby={p.blocked ? 'bill-blocked' : undefined}>
          {p.draftLabel}
        </Button>
        <Button onClick={p.onIssue} disabled={p.busy}>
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
