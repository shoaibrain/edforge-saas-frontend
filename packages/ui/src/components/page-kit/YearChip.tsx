/**
 * The academic year a page is showing, and a menu to switch it. Lives in a
 * page's hero band, never in the header. Each app passes its own words and
 * its area hue, so the chip carries no i18n of its own.
 */
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '../../utils'

export interface YearOption {
  yearId: string
  name: string
  isCurrent?: boolean
  /** "Apr 2026 – Apr 2027" or the BS span; shown in the menu. */
  span?: string
}

export interface YearChipLabels {
  /** Word before the year, e.g. "Year". Empty to show the year alone. */
  label: string
  current: string
  closed: string
  /** Accessible name of the button, e.g. "Academic year 2083, current. Change year". */
  change: (year: string, state: string) => string
}

export type YearChipHue = 'violet' | 'gold' | 'teal' | 'orange' | 'blue'

const HOVER: Record<YearChipHue, string> = {
  violet: 'hover:border-[rgb(var(--crayon-violet))]',
  gold: 'hover:border-[rgb(var(--crayon-gold))]',
  teal: 'hover:border-[rgb(var(--crayon-teal))]',
  orange: 'hover:border-[rgb(var(--crayon-orange))]',
  blue: 'hover:border-[rgb(var(--crayon-blue))]',
}

const CHECK: Record<YearChipHue, string> = {
  violet: 'text-[rgb(var(--crayon-violet-ink))]',
  gold: 'text-[rgb(var(--crayon-gold-ink))]',
  teal: 'text-[rgb(var(--crayon-teal-ink))]',
  orange: 'text-[rgb(var(--crayon-orange-ink))]',
  blue: 'text-[rgb(var(--crayon-blue-ink))]',
}

export interface YearChipProps {
  years: readonly YearOption[]
  value: string
  onChange: (yearId: string) => void
  labels: YearChipLabels
  hue?: YearChipHue
  size?: 'sm' | 'md'
}

export function YearChip({ years, value, onChange, labels, hue = 'violet', size = 'sm' }: YearChipProps) {
  const selected = years.find((y) => y.yearId === value) ?? years[0]
  if (!selected) return null
  const state = selected.isCurrent ? labels.current : labels.closed
  return (
    <Menu as="div" className="relative">
      <MenuButton
        aria-label={labels.change(selected.name, state)}
        className={cn(
          'inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg py-1 text-left border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-2.5 text-sm text-[rgb(var(--text-secondary))]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
          HOVER[hue],
          size === 'md' ? 'min-h-11' : 'min-h-8 touch:min-h-11',
        )}
      >
        {labels.label}{' '}
        <b className="font-bold tabular-nums text-[rgb(var(--text-primary))]">{selected.name}</b>{' '}
        <span
          className={cn(
            'inline-flex h-5 items-center rounded-md px-1.5 text-xs font-semibold',
            selected.isCurrent ? 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
          )}
        >
          {state}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
      </MenuButton>
      <MenuItems
        anchor="bottom start"
        className="z-50 mt-1 flex min-w-64 flex-col gap-0.5 rounded-xl bg-[rgb(var(--background-secondary))] p-1.5 shadow-lg ring-1 ring-[rgb(var(--border-primary)/0.3)] focus:outline-none"
      >
        {years.map((y) => (
          <MenuItem key={y.yearId}>
            <button
              type="button"
              onClick={() => onChange(y.yearId)}
              className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-[rgb(var(--text-primary))] data-[focus]:bg-[rgb(var(--background-tertiary))]"
            >
              <Check className={cn('h-4 w-4', y.yearId === selected.yearId ? CHECK[hue] : 'invisible')} aria-hidden="true" />
              <b className="font-semibold">{y.name}</b>
              <span className="ml-auto text-xs text-[rgb(var(--text-secondary))]">
                {y.isCurrent ? labels.current : labels.closed}
                {y.span ? ` · ${y.span}` : ''}
              </span>
            </button>
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  )
}
