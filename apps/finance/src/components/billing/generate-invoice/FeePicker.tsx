/**
 * "Add a fee": opens on focus with every fee that can go on this invoice,
 * grouped by type; typing narrows the list. Fees that cannot be added stay
 * visible, greyed, with the reason. After adding, the box clears and keeps
 * focus so the next fee is one keystroke away.
 *
 * ARIA combobox pattern: the input owns a listbox, the active option is
 * `aria-activedescendant`, ↑ ↓ move, Enter adds, Escape closes.
 */

import { useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { Input, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

export interface PickerOption {
  key: string
  label: string
  /** "Monthly", "Annual · Grade 1 only", … */
  meta: string
  amount: number
  /** Why it can't be added; shown in place of the amount's emphasis. */
  disabledReason?: ReactNode
}

export interface PickerGroup {
  label: string
  options: PickerOption[]
}

interface FeePickerProps {
  groups: ReadonlyArray<PickerGroup>
  /** Fees that apply to nobody here, summarised at the end of the list. */
  notApplicable?: { label: string; names: string[] }
  onAdd: (key: string) => void
  format: (amount: number) => string
  disabled?: boolean
  /** Shown in place of the list while it can't be used. */
  disabledMessage?: string
}

const matches = (option: PickerOption, query: string) =>
  !query || option.label.normalize('NFC').toLowerCase().includes(query.normalize('NFC').toLowerCase())

export function FeePicker({ groups, notApplicable, onAdd, format, disabled, disabledMessage }: FeePickerProps) {
  const { t } = useTranslation('payments')
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [announce, setAnnounce] = useState('')

  const visible = useMemo(
    () =>
      groups
        .map((g) => ({ ...g, options: g.options.filter((o) => matches(o, query.trim())) }))
        .filter((g) => g.options.length > 0),
    [groups, query],
  )
  const flat = visible.flatMap((g) => g.options)
  const enabled = flat.filter((o) => !o.disabledReason)
  const activeOption = enabled[Math.min(active, enabled.length - 1)]

  const add = (option: PickerOption | undefined) => {
    if (!option || option.disabledReason) return
    onAdd(option.key)
    setQuery('')
    setActive(0)
    setAnnounce(t('generateInvoices.picker.added', { name: option.label }))
    inputRef.current?.focus()
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(i + 1, Math.max(enabled.length - 1, 0)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      if (open) {
        e.preventDefault()
        add(activeOption)
      }
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">
        {t('generateInvoices.picker.label')}
      </label>
      <Input
        ref={inputRef}
        id={`${id}-input`}
        role="combobox"
        aria-expanded={open && !disabled}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && activeOption ? `${id}-${activeOption.key}` : undefined}
        autoComplete="off"
        disabled={disabled}
        value={query}
        placeholder={disabled && disabledMessage ? disabledMessage : t('generateInvoices.picker.placeholder')}
        prefix={<Search className="h-4 w-4 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onKeyDown={onKeyDown}
      />
      <span className="sr-only" aria-live="polite">{announce}</span>
      {open && !disabled && (
        <div
          id={`${id}-list`}
          role="listbox"
          aria-label={t('generateInvoices.picker.label')}
          className="absolute left-0 right-0 z-20 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] p-1 shadow-lg"
          // Keep focus in the input while a mouse picks an option.
          onMouseDown={(e) => e.preventDefault()}
        >
          {visible.length === 0 && (
            <p className="px-3 py-3 text-sm text-[rgb(var(--text-tertiary))]">
              {t('generateInvoices.picker.noMatch', { query })}
            </p>
          )}
          {visible.map((group) => (
            <div key={group.label} role="group" aria-label={group.label}>
              <div className="px-3 pb-1 pt-2 text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
                {group.label}
              </div>
              {group.options.map((option) => {
                const isActive = option === activeOption
                return (
                  <div
                    key={option.key}
                    id={`${id}-${option.key}`}
                    role="option"
                    aria-selected={isActive}
                    aria-disabled={option.disabledReason ? true : undefined}
                    onClick={() => add(option)}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm',
                      option.disabledReason
                        ? 'cursor-default text-[rgb(var(--text-tertiary))]'
                        : 'cursor-pointer text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-secondary))]',
                      isActive && 'bg-[rgb(var(--state-success-bg))]',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    {option.disabledReason ? (
                      <span className="text-xs">{option.disabledReason}</span>
                    ) : (
                      <span className="text-xs text-[rgb(var(--text-tertiary))]">{option.meta}</span>
                    )}
                    <span className="w-24 text-right font-mono text-xs tabular-nums">{format(option.amount)}</span>
                  </div>
                )
              })}
            </div>
          ))}
          {notApplicable && notApplicable.names.length > 0 && !query && (
            <div className="border-t border-[rgb(var(--border-primary))] px-3 py-2 text-xs text-[rgb(var(--text-tertiary))]">
              <span className="font-semibold">{notApplicable.label}</span> {notApplicable.names.join(', ')}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
