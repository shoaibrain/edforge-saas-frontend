/**
 * StatusChoice — a row-level choice of two to four statuses (#717 spec §3.6):
 * student attendance (Academics) and staff attendance (People), two modules
 * that cannot import each other. It sets a value (`radiogroup`); the
 * SegmentedControl switches views.
 *
 * One compact track (about 34px tall) whose segments keep a 44px tap area.
 * The selected segment lifts: neutral → the white chip, warning/success → the
 * soft status fill, danger → the solid fill, so exceptions stand out.
 * Tapping the selected segment does nothing: a slip of the thumb never clears
 * a mark.
 */
import { useRef, type KeyboardEvent } from 'react'
import { cn } from '../../utils'

export type StatusChoiceTone = 'neutral' | 'success' | 'warning' | 'danger'

export interface StatusChoiceOption<V extends string> {
  value: V
  /** The letter shown in the segment: "P", "A", "L" (ne: "उ", "अ", "ढि"). */
  short: string
  /** The full word, used as the accessible name and tooltip: "Present". */
  label: string
  tone: StatusChoiceTone
  disabled?: boolean
  /** Why it is disabled, e.g. "Marked in Class 5 B". Read out and shown as a tooltip. */
  disabledReason?: string
}

export interface StatusChoiceProps<V extends string> {
  value: V | null
  onChange: (value: V) => void
  /** Two to four options. */
  options: ReadonlyArray<StatusChoiceOption<V>>
  /** E.g. "Attendance for Student Name". */
  'aria-label': string
  /** The whole control is read-only (a closed day, no permission). */
  disabled?: boolean
  className?: string
}

const SELECTED: Record<StatusChoiceTone, string> = {
  neutral: 'bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] shadow-sm',
  success: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))] shadow-sm',
  warning: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))] shadow-sm',
  danger: 'bg-[rgb(var(--state-danger-fg))] text-[rgb(var(--background-secondary))] shadow-sm',
}

export function StatusChoice<V extends string>({
  value,
  onChange,
  options,
  'aria-label': ariaLabel,
  disabled = false,
  className,
}: StatusChoiceProps<V>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const enabled = options.map((o) => !disabled && !o.disabled)
  const selectedIndex = options.findIndex((o) => o.value === value)
  const focusIndex = selectedIndex >= 0 && enabled[selectedIndex] ? selectedIndex : enabled.indexOf(true)

  const choose = (index: number) => {
    if (!enabled[index] || options[index].value === value) return
    onChange(options[index].value)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (step === 0) return
    e.preventDefault()
    for (let i = 1; i <= options.length; i++) {
      const next = (index + step * i + options.length) % options.length
      if (enabled[next]) {
        refs.current[next]?.focus()
        choose(next)
        return
      }
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      className={cn('flex h-8.5 flex-none items-center rounded-[10px] bg-[rgb(var(--background-tertiary))] px-0.5', className)}
    >
      {options.map((option, index) => {
        const on = option.value === value
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[index] = el
            }}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={!enabled[index] && option.disabledReason ? `${option.label}. ${option.disabledReason}` : option.label}
            aria-disabled={!enabled[index] || undefined}
            title={option.disabledReason ?? option.label}
            tabIndex={index === focusIndex ? 0 : -1}
            onClick={() => choose(index)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={cn(
              // 44 × 44 tap area around a 30px visual segment, in every language (AC-14).
              '-my-1.25 grid h-11 min-w-11 place-items-center border-0 bg-transparent p-0',
              'focus-visible:outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-[rgb(var(--border-focus))]',
              enabled[index] ? 'cursor-pointer' : 'cursor-not-allowed',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid h-7.5 min-w-8.5 place-items-center whitespace-nowrap rounded-lg px-1 text-sm font-semibold transition-[background-color,color,box-shadow] duration-150 motion-reduce:transition-none',
                on ? SELECTED[option.tone] : 'text-[rgb(var(--text-secondary))]',
                !enabled[index] && 'opacity-35',
              )}
            >
              {option.short}
            </span>
          </button>
        )
      })}
    </div>
  )
}
