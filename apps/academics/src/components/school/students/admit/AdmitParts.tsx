import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { AlertTriangle, Check } from 'lucide-react'
import { cn, focusRing } from '@edforge/ui'

export const CARD = 'rounded-2xl bg-background-secondary shadow-raised'
const BTN = cn('inline-flex items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:cursor-not-allowed', focusRing)
export const FILLED = cn(BTN, 'min-h-10 touch:min-h-11 bg-tint text-on-tint hover:bg-tint-pressed disabled:opacity-45 disabled:hover:bg-tint')
export const GRAY = cn(BTN, 'min-h-10 touch:min-h-11 bg-background-tertiary text-text-primary')
export const PLAIN = cn(BTN, 'min-h-8 px-2 text-tint-ink hover:bg-tint-soft disabled:text-text-tertiary disabled:hover:bg-transparent')

export function Fld({ id, label, hint, error, wide, children }: { id: string; label: string; hint?: ReactNode; error?: string | null; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', wide && 'sm:col-span-2')}>
      <label htmlFor={id} id={`${id}-l`} className="text-phone-footnote font-semibold leading-4.5 text-text-secondary">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-h`} role="alert" className="m-0 text-phone-footnote leading-4.5 text-state-danger-fg">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-h`} className="m-0 text-phone-footnote leading-4.5 text-text-secondary">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export function FieldGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
}

/** The kit's `.ef-seg`: a radio group drawn as one segmented control. */
export function Segmented<V extends string>({ id, label, value, options, onChange, error }: { id: string; label: string; value: V | ''; options: readonly { value: V; label: string }[]; onChange: (v: V) => void; error?: string | null }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const at = options.findIndex((o) => o.value === value)
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (i + step + options.length) % options.length
    onChange(options[next].value)
    refs.current[next]?.focus()
  }
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span id={`${id}-l`} className="text-phone-footnote font-semibold leading-4.5 text-text-secondary">
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={`${id}-l`} aria-describedby={error ? `${id}-h` : undefined} className="inline-flex gap-0.5 self-start rounded-[10px] bg-background-tertiary p-0.5">
        {options.map((o, i) => (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            tabIndex={o.value === value || (at < 0 && i === 0) ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              'min-h-9 touch:min-h-11 rounded-lg px-3.5 text-sm font-semibold text-text-secondary',
              o.value === value && 'bg-background-elevated text-text-primary shadow-raised',
              focusRing,
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      {error && (
        <p id={`${id}-h`} role="alert" className="m-0 text-phone-footnote leading-4.5 text-state-danger-fg">
          {error}
        </p>
      )}
    </div>
  )
}

export type StepLook = 'current' | 'done' | 'todo'

/** One step of the form (`.adm-step`): its number, title, the answer once done, its fields while current. */
export function StepCard({ n, title, look, answer, editLabel, onEdit, children }: { n: string; title: string; look: StepLook; answer?: string | null; editLabel: string; onEdit?: () => void; children?: ReactNode }) {
  return (
    <section aria-current={look === 'current' ? 'step' : undefined} aria-label={title} data-step-look={look} className={cn(CARD, 'p-4 sm:p-5')}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'grid h-7 w-7 flex-none place-items-center rounded-full text-phone-footnote font-bold',
            look === 'current' ? 'bg-text-primary text-background-secondary' : look === 'done' ? 'bg-text-secondary text-background-secondary' : 'bg-background-tertiary text-text-secondary',
          )}
        >
          {n}
        </span>
        <h2 className={cn('m-0 flex-1 text-phone-body font-semibold leading-5.5', look === 'todo' ? 'text-text-secondary' : 'text-text-primary')}>{title}</h2>
        {look === 'done' && answer && onEdit && (
          <button type="button" className={PLAIN} onClick={onEdit} aria-label={`${editLabel}: ${title}`}>
            {editLabel}
          </button>
        )}
      </div>
      {look === 'done' && answer && <p className="m-0 ml-10 mt-2 text-phone-subhead leading-5 text-text-secondary">{answer}</p>}
      {look === 'current' && children && <div className="mt-4 flex flex-col gap-4">{children}</div>}
    </section>
  )
}

/** A row of a grouped list (`.lgrp .li`). */
export function Row({ lead, title, sub }: { lead: ReactNode; title: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex min-h-14 items-center gap-3 border-b border-separator px-4 py-2.5 last:border-b-0">
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block text-phone-subhead font-semibold leading-5 text-text-primary">{title}</span>
        {sub && <span className="block text-phone-footnote leading-4.5 text-text-secondary">{sub}</span>}
      </span>
    </div>
  )
}

export function Group({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div role={label ? 'group' : undefined} aria-label={label} className="overflow-hidden rounded-xl bg-background-secondary">
      {children}
    </div>
  )
}

/** A check's mark (`.adm-ck`). */
export function CheckMark({ bad }: { bad?: boolean }) {
  return (
    <span aria-hidden="true" className={cn('grid h-7 w-7 flex-none place-items-center rounded-full bg-background-tertiary', bad ? 'text-state-danger-fg' : 'text-text-secondary')}>
      {bad ? <AlertTriangle className="h-4 w-4" /> : <Check className="h-4 w-4" />}
    </span>
  )
}

export function GroupHead({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-phone-subhead font-semibold leading-5 text-text-secondary">{children}</h2>
}
