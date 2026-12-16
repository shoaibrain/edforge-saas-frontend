/**
 * Status chips that add up, an alert chip beside them and the "showing" line
 * (canvas `fx-chips`, `fx-chip--alert`, `fx-showing`). Each chip is a toggle
 * button (`aria-pressed`); the parent owns which one is on.
 */
import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn, focusRing } from '../../utils'

export interface FilterChip {
  id: string
  label: string
  count?: number | string
  pressed: boolean
}

const CHIP = 'inline-flex h-8 touch:h-11 items-center gap-1.5 rounded-full border px-3 text-sm'
const OFF = 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-primary)/0.75)]'
/** Pressed is the tint, like every other selection (HIG system rule 6); gold read as "late". */
const ON = 'border-transparent bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]'

export function FilterChips({ chips, onPick, label, className }: { chips: readonly FilterChip[]; onPick: (id: string) => void; label: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap items-center gap-2', className)}>
      {chips.map((c) => (
        <button key={c.id} type="button" aria-pressed={c.pressed} className={cn(CHIP, focusRing, c.pressed ? ON : OFF)} onClick={() => onPick(c.id)}>
          {c.label}
          {c.count !== undefined && <b className="font-semibold tabular-nums">{c.count}</b>}
        </button>
      ))}
    </div>
  )
}

export function AlertChip({ label, count, pressed, onClick }: { label: string; count: number | string; pressed: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        CHIP,
        focusRing,
        pressed
          ? 'border-transparent bg-[rgb(var(--crayon-red-soft))] font-semibold text-[rgb(var(--crayon-red-ink))]'
          : 'border-[rgb(var(--crayon-red)/0.6)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--crayon-red-ink))]',
      )}
    >
      <i aria-hidden="true" className="block h-2 w-2 rounded-full bg-[rgb(var(--crayon-red))]" />
      {label} <b className="font-semibold tabular-nums">{count}</b>
    </button>
  )
}

/** The thin rule between chip groups. */
export function ChipsDivider() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px bg-[rgb(var(--border-secondary))]" />
}

export function ChipsShowing({ children }: { children: ReactNode }) {
  return <span className="ml-auto text-xs text-[rgb(var(--text-tertiary))]">{children}</span>
}

export interface RemovableChip {
  id: string
  label: string
}

/**
 * Applied filters as removable chips under the phone list toolbar (#756 §6.5,
 * boards L2, L3): a 32px tint chip with an ×, inside a 44px target named
 * "Remove filter {name}". The row scrolls sideways rather than wrapping.
 */
export function RemovableFilterChips({
  chips,
  onRemove,
  removeLabel,
  label,
  className,
}: {
  chips: readonly RemovableChip[]
  onRemove: (id: string) => void
  /** The accessible name of a chip's remove button. */
  removeLabel: (name: string) => string
  /** The group's accessible name, e.g. "Filters". */
  label: string
  className?: string
}) {
  if (chips.length === 0) return null
  return (
    <div role="group" aria-label={label} className={cn('flex gap-1.5 overflow-x-auto pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', className)}>
      {chips.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-label={removeLabel(c.label)}
          onClick={() => onRemove(c.id)}
          className={cn('group flex h-11 flex-none items-center rounded-2xl border-0 bg-transparent p-0', focusRing)}
        >
          <span className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-2xl bg-[rgb(var(--tint-soft))] pe-2.5 ps-3 text-sm font-semibold text-[rgb(var(--tint-ink))]">
            {c.label}
            <X aria-hidden="true" strokeWidth={2.6} className="h-3.5 w-3.5 flex-none" />
          </span>
        </button>
      ))}
    </div>
  )
}
