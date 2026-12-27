import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '../../utils'

export interface ChoiceChip {
  value: string
  label: ReactNode
  /** A quieter word after the label, e.g. "2 days". */
  hint?: ReactNode
  disabled?: boolean
}

export interface ChoiceChipsProps {
  options: readonly ChoiceChip[]
  value?: string
  onChange: (value: string) => void
  'aria-label'?: string
  'aria-labelledby'?: string
  className?: string
}

const KEYS = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End']

/**
 * A field answered with one tap (shell kit .chips / .chip, as in "Which days" on Ask for leave):
 * a radiogroup of chips; the chosen one is tint-soft. Arrows, Home and End move the choice.
 */
export function ChoiceChips({ options, value, onChange, className, ...aria }: ChoiceChipsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0)
  const current = options.findIndex((o) => o.value === value)
  const focusable = current >= 0 && !options[current]?.disabled ? current : enabled[0]

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!KEYS.includes(e.key) || enabled.length === 0) return
    e.preventDefault()
    const at = Math.max(0, enabled.indexOf(focusable ?? -1))
    const next =
      e.key === 'Home' ? 0 : e.key === 'End' ? enabled.length - 1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (at + 1) % enabled.length : (at - 1 + enabled.length) % enabled.length
    const index = enabled[next]
    const option = index === undefined ? undefined : options[index]
    if (index === undefined || !option) return
    onChange(option.value)
    refs.current[index]?.focus()
  }

  return (
    <div role="radiogroup" className={cn('ef-chips', className)} onKeyDown={onKeyDown} {...aria}>
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(node) => {
            refs.current[i] = node
          }}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={i === focusable ? 0 : -1}
          disabled={o.disabled}
          className="ef-chip"
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.hint ? <>{' '}<small>{o.hint}</small></> : null}
        </button>
      ))}
    </div>
  )
}
