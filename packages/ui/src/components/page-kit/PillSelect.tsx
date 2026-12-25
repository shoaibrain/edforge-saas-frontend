/**
 * A filter as a pill: its name in quiet text, its value in bold, a chevron.
 * Sits in a toolbar beside SearchPill and the status chips, and is only as
 * wide as its value. A pill that narrows the page (a month, a grade) takes
 * the area hue while it does, like a pressed chip.
 */
import { Fragment } from 'react'
import { Listbox, ListboxButton, ListboxOption, ListboxOptions, Transition } from '@headlessui/react'
import { Check, ChevronDown } from 'lucide-react'
import { cn, focusRing, focusRingInset } from '../../utils'
import type { PulseTone } from './Pulse'

export interface PillSelectOption {
  value: string
  label: string
  /** How many rows the option would show, right-aligned in the menu (P-2 "Filters"); never on the pill. */
  count?: number | string
}

export interface PillSelectProps {
  /** The filter's name, shown before the value and used as its accessible name. */
  label: string
  value: string
  options: readonly PillSelectOption[]
  onChange: (value: string) => void
  /** The pill is narrowing the page: fill it with the hue. */
  active?: boolean
  hue?: PulseTone
  /** The value alone on the pill ("This year"); the name stays in the accessible name. */
  hideLabel?: boolean
  /** A pill that sits on the page ground: a hairline ring in place of a border, its chevron in ink. */
  onPage?: boolean
  className?: string
}

const ACTIVE: Record<PulseTone, string> = {
  blue: 'border-transparent bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  violet: 'border-transparent bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  orange: 'border-transparent bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  teal: 'border-transparent bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  gold: 'border-transparent bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  red: 'border-transparent bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
}

export function PillSelect({ label, value, options, onChange, active = false, hue = 'gold', className, hideLabel = false, onPage = false }: PillSelectProps) {
  const selected = options.find((o) => o.value === value) ?? options[0]
  return (
    <Listbox value={value} onChange={onChange}>
      <div className={cn('relative', className)}>
        <ListboxButton
          aria-label={hideLabel ? undefined : selected ? `${label}: ${selected.label}` : label}
          // Headless keeps Enter for submitting a form, as a native select does; a filter pill is a button.
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            e.currentTarget.click()
          }}
          className={cn(
            'inline-flex h-10 touch:h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm transition-colors duration-150',
            focusRing,
            active
              ? ACTIVE[hue]
              : 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-tertiary))] hover:border-[rgb(var(--border-primary)/0.75)]',
            onPage && 'border-0 font-medium leading-5.5 text-[rgb(var(--text-primary))] ring-1 ring-[rgb(var(--separator))]',
          )}
        >
          {/* Spaced so its words read apart: the name "Type: Any type" holds them (WCAG 2.5.3). */}
          {!hideLabel && <span>{label}</span>}{' '}
          <b className={cn(hideLabel ? 'font-medium' : 'font-semibold', active ? 'text-current' : 'text-[rgb(var(--text-primary))]')}>{selected?.label}</b>
          <ChevronDown className={onPage ? 'h-4 w-4' : 'h-3.5 w-3.5 opacity-70'} aria-hidden="true" />
        </ListboxButton>
        <Transition as={Fragment} leave="transition ease-exit duration-instant" leaveFrom="opacity-100" leaveTo="opacity-0">
          <ListboxOptions
            anchor="bottom start"
            className="z-50 max-h-72 min-w-[var(--button-width)] w-max overflow-auto rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] p-1 shadow-popover [--anchor-gap:4px] focus:outline-none"
          >
            {options.map((o) => (
              <ListboxOption
                key={o.value}
                value={o.value}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-[rgb(var(--text-primary))] data-[focus]:bg-[rgb(var(--background-tertiary))]',
                  focusRingInset,
                )}
              >
                {({ selected: isSelected }) => (
                  <>
                    <Check className={cn('h-4 w-4', isSelected ? 'text-[rgb(var(--action-primary-bg))]' : 'invisible')} aria-hidden="true" />
                    <span className="flex-1">{o.label}</span>
                    {o.count !== undefined && <span className="pl-6 text-xs tabular-nums text-[rgb(var(--text-secondary))]">{o.count}</span>}
                  </>
                )}
              </ListboxOption>
            ))}
          </ListboxOptions>
        </Transition>
      </div>
    </Listbox>
  )
}
