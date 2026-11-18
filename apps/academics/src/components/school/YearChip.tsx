/**
 * The academic year a school-wide page is showing, and a menu to switch it.
 * Lives in each page's hero, never in the header.
 */
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@edforge/ui'
import { useAcademicsI18n } from '../../lib/i18n'

export interface YearOption {
  yearId: string
  name: string
  isCurrent?: boolean
  /** "Apr 2026 – Apr 2027" or the BS span; shown in the menu. */
  span?: string
}

export function YearChip({ years, value, onChange, size = 'sm' }: { years: readonly YearOption[]; value: string; onChange: (yearId: string) => void; size?: 'sm' | 'md' }) {
  const { t } = useAcademicsI18n()
  const selected = years.find((y) => y.yearId === value) ?? years[0]
  if (!selected) return null
  const state = selected.isCurrent ? t('school.year.current') : t('school.year.closed')
  return (
    <Menu as="div" className="relative">
      <MenuButton
        aria-label={t('school.year.change', { year: selected.name, state })}
        className={cn(
          'inline-flex items-center gap-2 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-2.5 text-sm text-[rgb(var(--text-secondary))]',
          'hover:border-[rgb(var(--crayon-violet))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
          size === 'md' ? 'h-11' : 'h-8',
        )}
      >
        {t('school.year.label')}
        <b className="font-bold tabular-nums text-[rgb(var(--text-primary))]">{selected.name}</b>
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
              <Check className={cn('h-4 w-4', y.yearId === selected.yearId ? 'text-[rgb(var(--crayon-violet-ink))]' : 'invisible')} aria-hidden="true" />
              <b className="font-semibold">{y.name}</b>
              <span className="ml-auto text-xs text-[rgb(var(--text-tertiary))]">
                {y.isCurrent ? t('school.year.current') : t('school.year.closed')}
                {y.span ? ` · ${y.span}` : ''}
              </span>
            </button>
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  )
}
