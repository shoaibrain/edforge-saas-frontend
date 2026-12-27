/**
 * The Paper layout's controls, as the approved Print views draw them: which side of the sheet shows
 * (kit .ef-seg), a choice as a row of chips under its label (kit .fld .chips), the one Print button
 * naming what it makes, and the short list of what will print incomplete with its way to fix it.
 */
import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn, focusRing, focusRingInset } from '../../../utils'
import type { PaperDevice } from './device'

export interface PaperSideOption<V extends string> {
  value: V
  label: string
  icon?: ReactNode
}

export interface PaperSidesProps<V extends string> {
  device: PaperDevice
  options: readonly PaperSideOption<V>[]
  value: V
  onChange: (value: V) => void
  'aria-label': string
}

// kit/bundle.css .ef-seg lifts the chosen segment with a 0 1px 2px shadow at 8% black over --shadow-raised; no token carries it
const CHOSEN = 'bg-background-elevated text-text-primary shadow-[var(--shadow-raised),0_1px_2px_color-mix(in_srgb,black_8%,transparent)]'
const MOVES: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/** Fronts or Backs: one choice among a few, as radios; the arrows move it. */
export function PaperSides<V extends string>({ device, options, value, onChange, 'aria-label': label }: PaperSidesProps<V>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const current = Math.max(0, options.findIndex((o) => o.value === value))
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = MOVES[e.key]
    const to = step ? (current + step + options.length) % options.length : e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    onChange(options[to]!.value)
    refs.current[to]?.focus()
  }
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="relative inline-flex max-w-full flex-wrap gap-0.5 rounded-[10px] bg-background-tertiary p-0.5">
      {options.map((o, i) => {
        const on = i === current
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative z-[1] inline-flex min-w-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border-0 bg-transparent px-3.5 text-sm leading-5.5 font-semibold text-text-secondary [&>svg]:size-4',
              device === 'desktop' ? 'min-h-9' : 'min-h-11',
              /* allow-arbitrary-spacing: kit/bundle.css .ef-seg button eases colour, ground and lift together over duration-fast */
              '[transition:color_var(--duration-fast)_var(--ease-out),background-color_var(--duration-fast)_var(--ease-out),box-shadow_var(--duration-fast)]',
              on && CHOSEN,
              focusRingInset,
            )}
          >
            {o.icon}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export interface PaperChoiceOption<V extends string> {
  value: V
  label: string
}

export interface PaperChoiceProps<V extends string> {
  device: PaperDevice
  label: string
  options: readonly PaperChoiceOption<V>[]
  value: V
  onChange?: (value: V) => void
}

/** One choice of what prints ("Who", "Paper", "Valid until"): its label over a row of chips, the chosen one pressed. */
export function PaperChoice<V extends string>({ device, label, options, value, onChange }: PaperChoiceProps<V>) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} className="mb-4 flex flex-col gap-1.5">
      <span id={id} className="text-phone-footnote leading-4.5 font-semibold text-text-secondary">
        {label}
      </span>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange?.(o.value)}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-full border-0 px-3.5 py-1.5 text-sm leading-5.5 font-medium',
                device === 'desktop' ? 'min-h-9' : 'min-h-11',
                on ? 'bg-tint-soft text-tint-ink' : 'bg-background-tertiary text-text-primary',
                focusRing,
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

export interface PaperPrintProps {
  device: PaperDevice
  /** "Print 18 cards · 2 sheets": what the one button makes, with its count. */
  label: string
  icon: ReactNode
  onPrint?: () => void
  /** Quiet instead of filled: the choice isn't finished (a panel open over it). */
  quiet?: boolean
  /** Why it can't print now ("Making the cards needs the internet."): the button stays, said unavailable. */
  unavailable?: string
  /** What the button does, said under it ("Opens a PDF to print or save."). */
  note: string
}

export function PaperPrint({ device, label, icon, onPrint, quiet, unavailable, note }: PaperPrintProps) {
  const why = useId()
  const touch = device !== 'desktop'
  return (
    <div className="mt-1 mb-5.5 flex flex-col items-start gap-1.5">
      <button
        type="button"
        className={cn(
          'ef-btn leading-5.5',
          quiet || unavailable ? 'bg-background-tertiary text-text-primary hover:brightness-[.97]' : 'filled',
          touch && 'touch',
          device === 'phone' && 'w-full',
          focusRing,
        )}
        aria-disabled={unavailable ? true : undefined}
        aria-describedby={unavailable ? why : undefined}
        onClick={unavailable ? undefined : onPrint}
      >
        {icon}
        {label}
      </button>
      <p id={unavailable ? why : undefined} className="m-0 text-phone-footnote leading-5.5 text-text-secondary">
        {unavailable ?? note}
      </p>
    </div>
  )
}

/** What will print incomplete ("No photo yet"): a heading over a short group of rows, then the way to fix it. */
export function PaperList({ title, children, fix }: { title: string; children: ReactNode; fix?: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mt-0 mr-4 mb-1.5 ml-1 text-phone-footnote leading-4.5 font-semibold text-text-secondary">
        {title}
      </h2>
      <div className="overflow-hidden rounded-[var(--radius-md)] bg-background-secondary">{children}</div>
      {fix}
    </section>
  )
}

/** One row of the list: who, and what prints in their place. */
export function PaperListRow({ lead, title, sub }: { lead: ReactNode; title: ReactNode; sub: ReactNode }) {
  return (
    <div className="flex min-h-12 w-full cursor-default items-center gap-3 bg-background-secondary px-4 py-2 text-left">
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block text-phone-subhead leading-5.5 font-medium text-text-primary">{title}</span>
        <span className="block text-phone-footnote leading-4.5 text-text-secondary">{sub}</span>
      </span>
    </div>
  )
}

/** The way to fix what the list names ("Take their photos"). */
export function PaperFix({ href, icon, children, onClick }: { href: string; icon: ReactNode; children: ReactNode; onClick?: () => void }) {
  return (
    <a
      href={href}
      onClick={onClick}
      className={cn(
        'ml-1 inline-flex min-h-11 items-center gap-1.5 text-sm leading-5.5 font-medium text-tint no-underline [&>svg]:size-4.5',
        'touch:-mx-1 touch:-my-2.75 touch:inline-block touch:px-1 touch:py-2.75 touch:[&>svg]:inline-block touch:[&>svg]:align-baseline',
        focusRing,
      )}
    >
      {icon}
      {children}
    </a>
  )
}
