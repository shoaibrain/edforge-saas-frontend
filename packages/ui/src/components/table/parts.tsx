/**
 * Small pieces of the table kit: the 20px checkbox with its 44px reach
 * (DT-4), the lead cell's face and name, and the dropdown filter pill (D-17).
 */
import { forwardRef, useEffect, useRef, type ReactNode } from 'react'
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react'
import { Check, ChevronDown, Minus } from 'lucide-react'
import { cn, focusRing, focusRingInset } from '../../utils'
import type { SheetFilter } from './sheet'

export interface TickProps {
  checked: boolean
  mixed?: boolean
  label: string
  /** `shift`: the click held Shift (a range, DT-4). */
  onChange: (checked: boolean, shift: boolean) => void
  /** Rows take their checkbox out of the tab order: the row is the stop (DT-4 keyboard). */
  tabIndex?: number
  className?: string
}

/** A 20px box, 6px corners, a 1.5px `text-tertiary` ring; checked and mixed fill with `tint`. The input reaches 44px. */
export const Tick = forwardRef<HTMLInputElement, TickProps>(function Tick({ checked, mixed = false, label, onChange, tabIndex, className }, ref) {
  const inner = useRef<HTMLInputElement | null>(null)
  useEffect(() => {
    if (inner.current) inner.current.indeterminate = mixed
  }, [mixed])
  return (
    <span className={cn('relative inline-grid h-5 w-5 flex-none place-items-center align-middle', className)}>
      {/* eslint-disable-next-line edforge-design-system/prefer-ui-form-controls -- the row-select box of the table kit (DT-7), indeterminate for a partial selection */}
      <input
        ref={(el) => {
          inner.current = el
          if (typeof ref === 'function') ref(el)
          else if (ref) ref.current = el
        }}
        type="checkbox"
        checked={checked}
        aria-checked={mixed ? 'mixed' : checked}
        aria-label={label}
        tabIndex={tabIndex}
        data-tick=""
        onChange={(e) => onChange(e.target.checked, !!(e.nativeEvent as globalThis.MouseEvent).shiftKey)}
        onClick={(e) => e.stopPropagation()}
        className="peer absolute -inset-3 z-[1] m-0 cursor-pointer appearance-none rounded-lg opacity-0"
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none grid h-5 w-5 place-items-center rounded-md border-[1.5px] transition-colors duration-150 ease-out',
          'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-tint',
          checked || mixed ? 'border-tint bg-tint text-on-tint' : 'border-text-tertiary bg-background-secondary',
        )}
      >
        {mixed ? <Minus className="h-3.5 w-3.5" strokeWidth={3} /> : checked ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
      </span>
    </span>
  )
})

/** The lead cell: a face, the name people scan, and one quiet line under it. */
export function Who({ face, name, sub, picked }: { face?: ReactNode; name: ReactNode; sub?: ReactNode; picked?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3" data-clarity-mask="true">
      {face}
      <span className="min-w-0">
        <b className={cn('block truncate text-sm font-medium leading-5', picked ? 'text-tint-ink' : 'text-text-primary')}>{name}</b>
        {sub && <small className="block whitespace-nowrap text-phone-footnote leading-4.5 tabular-nums text-text-secondary">{sub}</small>}
      </span>
    </div>
  )
}

/**
 * A dropdown filter (`.ef-pill.on-page`): the label, then the value in
 * semibold, a chevron. 36px tall, 44px on touch; a chosen value turns it
 * `tint-soft` with `tint-ink`.
 */
export function FilterPill({ filter, value, onChange }: { filter: SheetFilter; value: string | undefined; onChange: (value: string | undefined) => void }) {
  const chosen = filter.choices.find((c) => c.value === value)
  const shown = chosen?.label ?? filter.all
  return (
    <Listbox value={value ?? ''} onChange={(v: string) => onChange(v || undefined)}>
      <div className="relative flex-none">
        <ListboxButton
          aria-label={`${filter.label}: ${shown}`}
          className={cn(
            'inline-flex h-9 touch:h-11 items-center gap-1.5 whitespace-nowrap rounded-full pe-3 ps-3.5 text-sm font-medium transition-colors duration-150',
            focusRing,
            chosen
              ? 'bg-tint-soft text-tint-ink'
              : 'bg-background-secondary text-text-primary shadow-[inset_0_0_0_0.5px_rgb(var(--separator))] hover:bg-background-tertiary',
          )}
        >
          <span>{filter.label}</span> <b className={cn('font-semibold', chosen ? 'text-current' : 'text-text-primary')}>{shown}</b>
          <ChevronDown className="h-4 w-4 opacity-70" aria-hidden="true" />
        </ListboxButton>
        <ListboxOptions
          anchor="bottom start"
          className="z-50 max-h-72 w-max min-w-[var(--button-width)] overflow-auto rounded-2xl bg-background-elevated p-1.5 shadow-popover [--anchor-gap:4px] focus:outline-none"
        >
          {[{ value: '', label: filter.all }, ...filter.choices].map((c) => (
            <ListboxOption
              key={c.value || '_all'}
              value={c.value}
              className={cn('flex cursor-pointer items-center gap-2 rounded-[10px] py-2 pe-3 ps-1.5 text-sm text-text-primary data-[focus]:bg-background-tertiary', focusRingInset)}
            >
              {({ selected }) => (
                <>
                  <Check className={cn('h-4 w-4', selected ? 'text-tint-ink' : 'invisible')} aria-hidden="true" />
                  <span className="flex-1">{c.label}</span>
                </>
              )}
            </ListboxOption>
          ))}
        </ListboxOptions>
      </div>
    </Listbox>
  )
}
