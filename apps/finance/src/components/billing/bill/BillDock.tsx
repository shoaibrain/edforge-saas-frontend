/**
 * The bar at the foot of Bill students: when it falls due, the earlier balance, the total, and Keep as draft or Issue.
 * On a phone only the total, why it can't issue yet (in full, wrapping) and the two actions stay pinned; when it
 * falls due and the earlier balance sit in the page above it, so the bar never covers a third of the screen.
 */
import { useTranslation } from '@edforge/i18n'
import { Button, Switch, cn, useIsPhone } from '@edforge/ui'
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
  const phone = useIsPhone()
  const settings = (
    <div data-testid="bill-dock-settings" className={cn('flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2', phone && 'rounded-2xl border border-[rgb(var(--border-primary)/0.4)] p-3')}>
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
  )
  const note = p.blocked ?? p.sub
  const blocked = p.blocked && (
    <span id="bill-blocked" className="sr-only">
      {p.blocked}
    </span>
  )
  const draft = (
    <Button variant="secondary" onClick={p.onDraft} disabled={p.busy} aria-describedby={p.blocked ? 'bill-blocked' : undefined} className={phone ? 'flex-1' : undefined}>
      {p.draftLabel}
    </Button>
  )
  const issue = (
    <Button onClick={p.onIssue} disabled={p.busy} aria-describedby={p.blocked ? 'bill-blocked' : undefined} className={phone ? 'flex-1' : undefined}>
      {p.issueLabel}
    </Button>
  )

  if (phone) {
    return (
      <>
        {settings}
        <div data-testid="bill-dock" className="sticky bottom-0 z-20 -mx-4 flex flex-col gap-2 border-t border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-primary))] px-4 pt-2 pb-[calc(0.5rem+var(--content-safe-bottom))]">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <p className={cn('min-w-0 text-xs', p.blocked ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]')} data-testid="bill-dock-note">
              {note}
            </p>
            <p className="shrink-0 font-bold tabular-nums text-[rgb(var(--text-primary))]">{p.total}</p>
          </div>
          <div className="flex gap-2">
            {draft}
            {issue}
          </div>
          {blocked}
        </div>
      </>
    )
  }

  return (
    <div data-testid="bill-dock" className="sticky bottom-0 z-20 -mx-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-primary))] px-6 py-3">
      {settings}
      <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-3">
        <div className="min-w-0 max-w-sm flex-1 text-right text-sm">
          <p className="font-bold tabular-nums text-[rgb(var(--text-primary))]">{p.total}</p>
          <p className={cn('truncate', p.blocked ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]')} title={note}>
            {note}
          </p>
        </div>
        {draft}
        {issue}
      </div>
      {blocked}
    </div>
  )
}
