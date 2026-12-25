import { useId } from 'react'
import { AlertTriangle, Check, Lock } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { Tooltip } from '../Tooltip'
import { GUIDED_ACCENT, type GuidedAccent } from './accent'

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
  accent?: GuidedAccent
  id?: string
  invalid?: boolean
  describedBy?: string
  className?: string
  /** The invoice form's look: rounded-full chips at least 44 px tall, a check mark when chosen. */
  pill?: boolean
  /** The kit's `.ef-pill`: borderless, filled, the chosen ones in the tint. */
  filled?: boolean
}

/**
 * ChipMultiSelect — toggle chips for a multi-choice such as grades. A locked
 * chip stays chosen, shows a lock and explains why on hover and focus (and to
 * screen readers); a warning chip is chosen but flagged.
 */
export function ChipMultiSelect({
  label,
  options,
  value,
  onChange,
  accent = 'teal',
  id,
  invalid,
  describedBy,
  className,
  pill = false,
  filled = false,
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
      className={cn('flex flex-wrap gap-1.5', className)}
    >
      {options.map((option, index) => {
        const locked = !!option.lockedReason
        const on = locked || chosen.has(option.value)
        const noteId = `${baseId}-${index}`
        const note = option.lockedReason ?? (on ? option.warning : undefined)
        const look = filled && !locked && !(on && option.warning)
          ? cn(
              'inline-flex h-9 min-w-11 items-center justify-center whitespace-nowrap rounded-full border-0 pl-3.5 pr-3 text-sm font-medium transition-colors touch:h-11',
              focusRing,
              on ? 'bg-tint-soft text-tint-ink' : 'bg-background-tertiary text-text-primary',
            )
          : cn(
              pill ? 'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border px-4 text-sm transition-colors' : 'inline-flex h-9 min-w-11 items-center justify-center gap-1.5 rounded-lg border px-3 text-sm transition-colors',
              focusRing,
              on && option.warning && !locked
                ? 'border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg))] font-semibold text-[rgb(var(--state-warning-fg))]'
                : on
                  ? cn(GUIDED_ACCENT[accent].selected, GUIDED_ACCENT[accent].ink, 'font-semibold')
                  : 'border-[rgb(var(--border-primary)/0.6)] bg-[rgb(var(--background-secondary))] font-medium text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
              locked && 'cursor-not-allowed',
            )
        const chip = (
          <button
            type="button"
            aria-pressed={on}
            aria-disabled={locked || undefined}
            aria-describedby={note ? noteId : undefined}
            onClick={() => toggle(option)}
            className={look}
          >
            {pill && on && !locked && !option.warning && <Check className="h-4 w-4" aria-hidden="true" />}
            {locked && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
            {on && option.warning && !locked && <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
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
