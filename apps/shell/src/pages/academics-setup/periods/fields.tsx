/** The two controls the Periods and bells editors draw themselves, each 44 px tall on every width. */
import { useId } from 'react'
import { cn } from '@/lib/utils'

/** A segmented choice of up to three (Class · Break · Other), each segment a pressed button. */
export function Choice({ label, value, options, onChange }: { label: string; value: string; options: readonly { value: string; label: string }[]; onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <span id={id} className="text-sm font-medium text-[rgb(var(--text-secondary))]">
        {label}
      </span>
      <div role="group" aria-labelledby={id} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
        {options.map((o) => {
          const on = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(o.value)}
              className={cn(
                'min-h-11 rounded-lg px-2 text-sm',
                on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'text-[rgb(var(--text-secondary))]',
              )}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** A whole-row on/off switch. */
export function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl bg-[rgb(var(--background-tertiary))] px-3 text-start text-phone-subhead text-[rgb(var(--text-primary))]"
    >
      <span>{label}</span>
      <span aria-hidden="true" className={cn('relative inline-flex h-6 w-11 flex-none rounded-full transition-colors', checked ? 'bg-[rgb(var(--tint))]' : 'bg-[rgb(var(--border-primary))]')}>
        <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-[rgb(var(--background-secondary))] shadow-sm transition-transform', checked ? 'translate-x-[1.375rem]' : 'translate-x-0.5')} />
      </span>
    </button>
  )
}
