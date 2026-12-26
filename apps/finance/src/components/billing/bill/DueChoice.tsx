/** When the bill falls due, and whether it shows what was owed before. */
import { useTranslation } from '@edforge/i18n'
import { Switch, cn } from '@edforge/ui'
import type { DuePreset } from '../../../lib/finance'

export interface DueChoiceProps {
  due: string
  dueAd: string
  preset: DuePreset
  onPreset: (p: DuePreset) => void
  monthName: string
  showEarlier: boolean
  onShowEarlier: (on: boolean) => void
}

export function DueChoice(p: DueChoiceProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.dock.${key}`, o)
  const presets: { id: DuePreset; label: string }[] = [
    { id: 'in15', label: k('in15') },
    { id: 'in30', label: k('in30') },
    { id: 'monthEnd', label: k('monthEnd', { month: p.monthName }) },
  ]
  return (
    <div className="flex min-w-0 flex-col items-start gap-2 border-t border-[rgb(var(--separator))] pt-3">
      <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
        {k('due')} <b className="font-semibold text-[rgb(var(--text-primary))]">{p.due}</b> {p.dueAd}
      </p>
      <div role="radiogroup" aria-label={k('due')} className="flex max-w-full flex-wrap rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
        {presets.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={p.preset === o.id}
            onClick={() => p.onPreset(o.id)}
            className={cn('min-h-11 whitespace-nowrap rounded-lg px-3 text-sm', p.preset === o.id ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]')}
          >
            {o.label}
          </button>
        ))}
      </div>
      <Switch checked={p.showEarlier} onChange={p.onShowEarlier} label={k('earlier')} size="sm" />
    </div>
  )
}
