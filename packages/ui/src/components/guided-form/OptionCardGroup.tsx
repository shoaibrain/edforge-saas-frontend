import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn, focusRing } from '../../utils'
import { GUIDED_ACCENT, type GuidedAccent } from './accent'

export interface OptionCard {
  value: string
  title: string
  hint?: string
  /** A small decorative picture under the hint, e.g. term bars. */
  visual?: ReactNode
  disabled?: boolean
}

export interface OptionCardGroupProps {
  /** Accessible name of the group. */
  label: string
  options: OptionCard[]
  value?: string
  onChange: (value: string) => void
  accent?: GuidedAccent
  id?: string
  invalid?: boolean
  /** id of help or error text under the group. */
  describedBy?: string
  className?: string
}

/**
 * OptionCardGroup — single choice shown as cards with a title and a hint
 * (course type). A radio group: Tab enters at the chosen card, arrow keys,
 * Home and End move the choice.
 */
export function OptionCardGroup({
  label,
  options,
  value,
  onChange,
  accent = 'teal',
  id,
  invalid,
  describedBy,
  className,
}: OptionCardGroupProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0)
  const selectedIndex = options.findIndex((o) => o.value === value)
  const tabStop = selectedIndex >= 0 && !options[selectedIndex].disabled ? selectedIndex : enabled[0]

  const move = (from: number, step: 1 | -1 | 'first' | 'last') => {
    if (enabled.length === 0) return
    let next: number
    if (step === 'first') next = enabled[0]
    else if (step === 'last') next = enabled[enabled.length - 1]
    else {
      const at = enabled.indexOf(from)
      next = enabled[(at + step + enabled.length) % enabled.length]
    }
    onChange(options[next].value)
    refs.current[next]?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const keys: Record<string, 1 | -1 | 'first' | 'last'> = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1,
      Home: 'first',
      End: 'last',
    }
    const step = keys[event.key]
    if (step === undefined) return
    event.preventDefault()
    move(index, step)
  }

  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={cn('grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2', className)}
    >
      {options.map((option, index) => {
        const checked = option.value === value
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[index] = el
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-disabled={option.disabled || undefined}
            tabIndex={index === tabStop ? 0 : -1}
            onClick={() => !option.disabled && onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'flex flex-col gap-0.5 rounded-lg border px-3 py-2.5 text-left transition-colors',
              focusRing,
              checked
                ? GUIDED_ACCENT[accent].selected
                : 'border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
              option.disabled && 'cursor-not-allowed opacity-50',
            )}
          >
            <span
              className={cn(
                'text-sm font-semibold',
                checked ? GUIDED_ACCENT[accent].ink : 'text-[rgb(var(--text-primary))]',
              )}
            >
              {option.title}
            </span>
            {option.hint && (
              <span className={cn('text-xs', checked ? GUIDED_ACCENT[accent].ink : 'text-[rgb(var(--text-tertiary))]')}>
                {option.hint}
              </span>
            )}
            {option.visual}
          </button>
        )
      })}
    </div>
  )
}
