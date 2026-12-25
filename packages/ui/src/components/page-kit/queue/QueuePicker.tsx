/**
 * What narrows the month bar, as a pill that names the choice and opens a menu
 * (kit `ef-pill` with `am-pop`): a check at the left of the one on show.
 * Keyboard follows the menu pattern: arrows move, Home and End jump, Escape
 * closes and returns to the pill, Tab closes. On a phone the menu opens upward.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '../../../utils'
import { queuePill } from './Queue'
import { useQueueDevice } from './device'

export interface QueuePickerProps {
  /** The menu's name: "Whose leave to show". */
  label: string
  options: ReadonlyArray<{ value: string; label: string }>
  value: string
  onChange: (value: string) => void
}

export function QueuePicker({ label, options, value, onChange }: QueuePickerProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()
  const up = useQueueDevice() === 'phone'
  const chosen = options.find((o) => o.value === value) ?? options[0]

  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true })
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
      close()
    } else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <span ref={root} className="relative inline-flex">
      <button ref={trigger} type="button" className={queuePill} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <span className="max-w-36 truncate">{chosen?.label}</span>
        <ChevronDown aria-hidden="true" className="h-4 w-4" />
      </button>
      {open && (
        <div
          ref={menu}
          id={id}
          role="menu"
          aria-label={label}
          onKeyDown={onKeyDown}
          className={cn(
            'absolute z-30 max-h-[60vh] min-w-58 overflow-y-auto rounded-2xl bg-background-elevated p-1.5 shadow-[var(--shadow-popover),0_0_0_0.5px_rgb(var(--separator))]',
            up ? 'bottom-[calc(100%+6px)] left-0' : 'top-[calc(100%+6px)] right-0',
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
