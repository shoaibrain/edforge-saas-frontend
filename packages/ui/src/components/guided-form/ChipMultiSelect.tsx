import { useId } from 'react'
import { AlertTriangle, Lock } from 'lucide-react'
import { cn } from '../../utils'
import type { GuidedAccent } from './accent'
import { Tooltip } from '../Tooltip'

export interface ChipOption {
  value: string
  label: string
  /** The chip is chosen and can't be removed; the reason shows on hover and focus. */
  lockedReason?: string
  /** A chosen chip that needs attention, e.g. outside the subject's grade band. */
  warning?: string
}

export interface ChipMultiSelectProps {
  /** Accessible name of the group. */
  label: string
  options: ChipOption[]
  value: string[]
  onChange: (value: string[]) => void
  id?: string
  invalid?: boolean
  describedBy?: string
  className?: string
  /** Ignored: the two older forms that pass these drop them when they are rebuilt (the design gate
   * would otherwise ask for a whole-file cleanup of both). */
  accent?: GuidedAccent
  pill?: boolean
}

/**
 * ChipMultiSelect — the kit's chips (`.ef-chip`) for a multi-choice such as grades. A locked
 * chip stays chosen, shows a lock and explains why on hover and focus (and to
 * screen readers); a warning chip is chosen but flagged.
 */
export function ChipMultiSelect({
  label,
  options,
  value,
  onChange,
  id,
  invalid,
  describedBy,
  className,
}: ChipMultiSelectProps) {
  const baseId = useId()
  const chosen = new Set(value)

  const toggle = (option: ChipOption) => {
    if (option.lockedReason) return
    onChange(
      chosen.has(option.value)
        ? value.filter((v) => v !== option.value)
        : options.filter((o) => o.value === option.value || chosen.has(o.value)).map((o) => o.value),
    )
  }

  return (
    <div
      id={id}
      role="group"
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={cn('ef-chips', className)}
    >
      {options.map((option, index) => {
        const locked = !!option.lockedReason
        const on = locked || chosen.has(option.value)
        const noteId = `${baseId}-${index}`
        const note = option.lockedReason ?? (on ? option.warning : undefined)
        const chip = (
          <button
            type="button"
            aria-pressed={on}
            aria-disabled={locked || undefined}
            aria-describedby={note ? noteId : undefined}
            onClick={() => toggle(option)}
            className={cn(
              'ef-chip justify-center',
              on && option.warning && !locked && 'bg-[rgb(var(--state-warning-bg))]! text-[rgb(var(--state-warning-fg))]!',
              locked && 'cursor-not-allowed',
            )}
          >
            {locked && <Lock className="h-3.5! w-3.5!" aria-hidden="true" />}
            {on && option.warning && !locked && <AlertTriangle className="h-3.5! w-3.5!" aria-hidden="true" />}
            {option.label}
          </button>
        )
        // The note sits beside the button, not in it, so it describes the chip without joining its name.
        const noteEl = note ? (
          <span id={noteId} className="sr-only">
            {note}
          </span>
        ) : null
        return locked ? (
          <span key={option.value} className="inline-flex">
            <Tooltip content={option.lockedReason as string} side="top" sideOffset={6} className="inline-flex">
              {chip}
            </Tooltip>
            {noteEl}
          </span>
        ) : (
          <span key={option.value} className="inline-flex">
            {chip}
            {noteEl}
          </span>
        )
      })}
    </div>
  )
}
