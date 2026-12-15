import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { Check, type LucideIcon } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { GUIDED_ACCENT, type GuidedAccent } from './accent'
import { CRAYON_INK, type CrayonHue } from '../hig/tones'

export interface OptionCard {
  value: string
  title: string
  hint?: string
  /** A small decorative picture under the hint, e.g. term bars. */
  visual?: ReactNode
  /** `pill` shape: a small icon before the title, in the one accent. */
  icon?: LucideIcon
  /** The icon's crayon: a meaning, not a decoration (the exam types, who sits). */
  iconHue?: CrayonHue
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
  /** `pill`: the invoice form's look: rounded-full choices at least 44 px tall, one accent, a check mark and a stronger ring when chosen; the chosen option's hint reads once under the group. */
  shape?: 'card' | 'pill'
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
  shape = 'card',
}: OptionCardGroupProps) {
  const pill = shape === 'pill'
  const hintId = useId()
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

  const chosen = options.find((o) => o.value === value)
  const pillHint = pill ? chosen?.hint : undefined

  return (
    <>
      <div
        id={id}
        role="radiogroup"
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={[describedBy, pillHint ? hintId : undefined].filter(Boolean).join(' ') || undefined}
        className={cn(pill ? 'flex flex-wrap gap-2' : 'grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2', className)}
      >
        {options.map((option, index) => {
          const checked = option.value === value
          const Icon = option.icon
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
                'border text-left transition-colors',
                pill ? 'inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2' : 'flex flex-col gap-0.5 rounded-lg px-3 py-2.5',
                focusRing,
                checked
                  ? pill
                    ? 'border-2 border-[rgb(var(--crayon-teal))] bg-[rgb(var(--crayon-teal-soft))] ring-2 ring-[rgb(var(--crayon-teal)/0.35)]'
                    : GUIDED_ACCENT[accent].selected
                  : pill
                    ? 'border-[rgb(var(--border-primary)/0.5)] bg-[rgb(var(--background-primary))] hover:border-[rgb(var(--crayon-teal))]'
                    : 'border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
                option.disabled && 'cursor-not-allowed opacity-50',
              )}
            >
              {pill && (checked ? <Check className="h-4 w-4 flex-none text-[rgb(var(--crayon-teal-ink))]" aria-hidden="true" /> : Icon ? <Icon className={cn('h-4 w-4 flex-none', option.iconHue ? CRAYON_INK[option.iconHue] : 'text-[rgb(var(--text-secondary))]')} aria-hidden="true" /> : null)}
              <span
                className={cn(
                  pill ? 'text-base font-semibold' : 'text-sm font-semibold',
                  checked ? (pill ? 'text-[rgb(var(--crayon-teal-ink))]' : GUIDED_ACCENT[accent].ink) : 'text-[rgb(var(--text-primary))]',
                )}
              >
                {option.title}
              </span>
              {!pill && option.hint && (
                <span className={cn('text-xs', checked ? GUIDED_ACCENT[accent].ink : 'text-[rgb(var(--text-tertiary))]')}>{option.hint}</span>
              )}
              {!pill && option.visual}
            </button>
          )
        })}
      </div>
      {pillHint && (
        <p id={hintId} className="m-0 mt-2 text-sm text-[rgb(var(--text-secondary))]">
          {pillHint}
        </p>
      )}
    </>
  )
}
