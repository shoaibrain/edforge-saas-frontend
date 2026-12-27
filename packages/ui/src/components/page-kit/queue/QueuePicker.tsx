/**
 * What narrows the month bar, as a pill that names the choice and opens a menu
 * (kit `ef-pill` with `am-pop`): a check at the left of the one on show.
 * Keyboard follows the menu pattern: arrows move, Home and End jump, Escape
 * closes and returns to the pill, Tab closes. On a phone the menu opens upward.
 * As a form's `field` (People, Which leave) it is the width of the form, says
 * `placeholder` until something is chosen, and opens its menu under itself.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import { queuePill } from './Queue'
import { useQueueDevice } from './device'

export interface QueuePickerProps {
  /** The menu's name: "Whose leave to show". */
  label: string
  options: ReadonlyArray<{ value: string; label: string }>
  /** Undefined until a `field` is answered. */
  value: string | undefined
  onChange: (value: string) => void
  look?: 'pill' | 'field'
  /** The id of a `field`'s label, read before the choice. */
  labelledBy?: string
  placeholder?: string
}

const field = cn(
  'flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 py-2 text-left text-sm leading-5.5 text-[rgb(var(--text-primary))] touch:min-h-11 touch:py-2.5',
  focusRing,
)

export function QueuePicker({ label, options, value, onChange, look = 'pill', labelledBy, placeholder }: QueuePickerProps) {
  const isField = look === 'field'
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()
  const up = useQueueDevice() === 'phone' && !isField
  const chosen = options.find((o) => o.value === value) ?? (isField ? undefined : options[0])

  useEffect(() => {
    if (!open) return
    const first = menu.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? menu.current?.querySelector<HTMLElement>('[role="menuitemradio"]')
    first?.focus({ preventScroll: true })
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]')]
    const at = items.indexOf(document.activeElement as HTMLElement)
    const next = { ArrowDown: (at + 1) % items.length, ArrowUp: (at - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[e.key]
    if (next !== undefined) {
      e.preventDefault()
      items[next]?.focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      // The panel the field stands in would close too.
      e.stopPropagation()
      close()
    } else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <span ref={root} className={cn('relative', isField ? 'block' : 'inline-flex')}>
      <button ref={trigger} type="button" className={isField ? field : queuePill} aria-labelledby={labelledBy && `${labelledBy} ${id}-value`} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <span id={`${id}-value`} className={cn('truncate', !isField && 'max-w-36')}>{chosen?.label ?? placeholder}</span>
        <ChevronDown aria-hidden="true" className={cn('flex-none', isField ? 'h-5 w-5' : 'h-4 w-4')} />
      </button>
      {open && (
        <div
          ref={menu}
          id={id}
          role="menu"
          aria-label={label}
          onKeyDown={onKeyDown}
          className={cn(
            'absolute z-30 overflow-y-auto rounded-2xl bg-background-elevated p-1.5 shadow-[var(--shadow-popover),0_0_0_0.5px_rgb(var(--separator))]',
            isField ? 'top-[calc(100%+6px)] left-0 max-h-75 min-w-60' : 'max-h-[60vh] min-w-58',
            !isField && (up ? 'bottom-[calc(100%+6px)] left-0' : 'top-[calc(100%+6px)] right-0'),
          )}
        >
          {options.map((o) => {
            const on = o.value === chosen?.value
            return (
              <button
                key={o.value}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                tabIndex={-1}
                onClick={() => {
                  close()
                  onChange(o.value)
                }}
                className="flex min-h-8.5 w-full items-center gap-2 rounded-[10px] border-0 bg-transparent py-1.25 pe-3 ps-1.5 text-left text-sm leading-5.5 text-text-primary outline-none hover:bg-[color-mix(in_srgb,rgb(var(--text-primary))_6%,transparent)] focus-visible:bg-[color-mix(in_srgb,rgb(var(--text-primary))_6%,transparent)] touch:min-h-11 touch:text-base"
              >
                <span aria-hidden="true" className="grid h-5 w-5 flex-none place-items-center">{on && <Check className="h-4 w-4 stroke-[2.25]" />}</span>
                {o.label}
              </button>
            )
          })}
        </div>
      )}
    </span>
  )
}
