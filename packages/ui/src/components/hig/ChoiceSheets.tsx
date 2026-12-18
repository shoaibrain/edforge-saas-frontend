/**
 * FilterSheet and PickerSheet — the two list sheets every module needs
 * (#717 spec §3.4, §10.5). Both are bottom sheets and Android back closes them.
 *
 * FilterSheet is the list data view's sheet (#756 §6.5, board L1): a grabber,
 * "Reset · Filters · Done", each group a label over wrapping 44px chips, and
 * "Show N results" with N counted live from the draft. It keeps a draft and
 * calls `onApply` once with the whole thing (Done or Show), so filtering costs
 * one request per apply, not per tap; the scrim and back close without
 * applying. PickerSheet picks one value from full-bleed rows and closes
 * (paper, class, leave type, opt-in fee).
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { cn, focusRing, focusRingInset } from '../../utils'
import { Sheet } from '../Sheet'
import { SearchBar } from './SearchBar'
import { useHigLabels } from './labels'

export interface ChoiceOption {
  value: string
  label: string
  /** One line under the label, e.g. "NPR 1,500 a month". */
  description?: string
  /** Shown at the trailing edge, e.g. a result count. */
  count?: number
  /** Shown and announced, but cannot be chosen (a saved value no longer offered). */
  disabled?: boolean
}

function OptionRow({
  option,
  checked,
  role,
  onSelect,
}: {
  option: ChoiceOption
  checked: boolean
  role: 'radio' | 'checkbox'
  onSelect: () => void
}) {
  return (
    <li>
      <button
        type="button"
        role={role}
        aria-checked={checked}
        aria-disabled={option.disabled || undefined}
        onClick={option.disabled ? undefined : onSelect}
        className={cn(
          'flex w-full items-center gap-3 border-0 bg-transparent px-4 text-left',
          option.disabled ? 'cursor-not-allowed text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))] active:bg-[rgb(var(--background-tertiary))]',
          option.description ? 'min-h-15 py-2' : 'min-h-12',
          focusRingInset,
        )}
      >
        <span className="min-w-0 flex-1">
          <span className={cn('block text-base leading-snug', checked && 'font-semibold text-[rgb(var(--tint-ink))]')}>{option.label}</span>
          {option.description && <span className="block text-sm text-[rgb(var(--text-secondary))]">{option.description}</span>}
        </span>
        {option.count !== undefined && (
          <span className="flex-none text-sm tabular-nums text-[rgb(var(--text-secondary))]">{option.count}</span>
        )}
        <Check
          aria-hidden="true"
          className={cn('h-4.5 w-4.5 flex-none text-[rgb(var(--tint-ink))]', checked ? 'visible' : 'invisible')}
        />
      </button>
    </li>
  )
}

// ---------------------------------------------------------------------------
// FilterSheet
// ---------------------------------------------------------------------------

export interface FilterSheetSection {
  id: string
  label: string
  /** Who or what this filter narrows, in plain words. */
  footer?: string
  type: 'single' | 'multi'
  options: readonly ChoiceOption[]
}

export type FilterValue = Record<string, string | string[]>

export interface FilterSheetProps {
  open: boolean
  onClose: () => void
  /** @default common.hig.filters */
  title?: string
  sections: readonly FilterSheetSection[]
  value: Readonly<FilterValue>
  /** Called once with the whole draft, by Done or "Show N results". */
  onApply: (value: FilterValue) => void
  /** The values Reset returns the draft to. @default {} */
  resetValue?: Readonly<FilterValue>
  /**
   * The results the draft would show: a number known for the current draft,
   * or a function of the draft, so "Show N results" counts live as chips
   * change. It must be the count the list will show (#756 §11).
   */
  resultCount?: number | ((draft: Readonly<FilterValue>) => number | undefined)
  /**
   * Told the draft while the sheet is open, for a list that counts on the
   * server: it debounces the draft into one count request and passes the
   * answer back as `resultCount` (undefined while it is on the way).
   */
  onDraftChange?: (draft: Readonly<FilterValue>) => void
  /**
   * The button's words for a known count, when "Show N results" would claim
   * more than the list knows: a list filtered over the pages loaded so far
   * says so ("Show 3 loaded"). Defaults to "Show N results".
   */
  resultLabel?: (count: number) => string
}

const CHIP = 'inline-flex h-11 items-center gap-1.5 rounded-[22px] border-0 px-4 text-phone-subhead font-medium'
const CHIP_ON = 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))] shadow-[inset_0_0_0_1.5px_rgb(var(--tint))]'
const CHIP_OFF = 'bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_0.5px_rgb(var(--separator))] phone-portrait:shadow-[inset_0_0_0_0.5px_rgb(var(--border-primary)/0.15)]'
const SHEET_TEXT_BUTTON = 'h-11 rounded-lg border-0 bg-transparent px-2.5 text-phone-body text-[rgb(var(--tint))]'

export function FilterSheet({ open, onClose, title, sections, value, onApply, resetValue = {}, resultCount, onDraftChange, resultLabel }: FilterSheetProps) {
  const labels = useHigLabels()
  const [draft, setDraft] = useState<FilterValue>(() => ({ ...value }))
  const baseId = useId()
  const heading = title ?? labels.filters

  // A fresh draft every time the sheet opens (state adjusted during render).
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setDraft({ ...value })
  }

  const draftChanged = useRef(onDraftChange)
  draftChanged.current = onDraftChange
  useEffect(() => {
    if (open) draftChanged.current?.(draft)
  }, [open, draft])

  const toggle = (section: FilterSheetSection, optionValue: string) => {
    setDraft((prev) => {
      if (section.type === 'single') {
        const current = prev[section.id]
        const on = Array.isArray(current) ? current.includes(optionValue) : current === optionValue
        if (!on) return { ...prev, [section.id]: optionValue }
        // A chip that is on turns off again: back to the reset value, or nothing.
        const next = { ...prev }
        if (resetValue[section.id] !== undefined && resetValue[section.id] !== optionValue) next[section.id] = resetValue[section.id]
        else delete next[section.id]
        return next
      }
      const current = Array.isArray(prev[section.id]) ? (prev[section.id] as string[]) : []
      const next = current.includes(optionValue) ? current.filter((v) => v !== optionValue) : [...current, optionValue]
      return { ...prev, [section.id]: next }
    })
  }

  const apply = () => {
    onApply(draft)
    onClose()
  }

  const count = typeof resultCount === 'function' ? resultCount(draft) : resultCount

  return (
    <Sheet
      open={open}
      onClose={onClose}
      ariaLabel={heading}
      padded={false}
      bodyLayout="fill"
      closeOnBack
      closeLabel={labels.close}
      appearance="grouped"
      className="max-h-[80dvh] [--sheet-max-h:80dvh]"
    >
      <div className="flex flex-none items-center justify-between px-2">
        <button type="button" onClick={() => setDraft({ ...resetValue })} className={cn(SHEET_TEXT_BUTTON, focusRingInset)}>
          {labels.reset}
        </button>
        <h2 className="m-0 text-phone-body font-semibold text-[rgb(var(--text-primary))]">{heading}</h2>
        <button type="button" onClick={apply} className={cn(SHEET_TEXT_BUTTON, 'font-semibold', focusRingInset)}>
          {labels.done}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-1">
        {sections.map((section) => {
          const headingId = `${baseId}-${section.id}`
          const selected = draft[section.id]
          const isChecked = (v: string) => (Array.isArray(selected) ? selected.includes(v) : selected === v)
          return (
            <section key={section.id} aria-labelledby={headingId}>
              <h3 id={headingId} className="m-0 mb-2 mt-3.5 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
                {section.label}
              </h3>
              <div role={section.type === 'single' ? 'radiogroup' : 'group'} aria-labelledby={headingId} className="flex flex-wrap gap-2">
                {section.options.map((option) => {
                  const on = isChecked(option.value)
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role={section.type === 'single' ? 'radio' : 'checkbox'}
                      aria-checked={on}
                      onClick={() => toggle(section, option.value)}
                      className={cn(CHIP, on ? CHIP_ON : CHIP_OFF, focusRing)}
                    >
                      {on && <Check aria-hidden="true" strokeWidth={2.6} className="h-4 w-4 flex-none" />}
                      {option.label}
                    </button>
                  )
                })}
              </div>
              {section.footer && <p className="m-0 pt-1.5 text-xs leading-snug text-[rgb(var(--text-tertiary))]">{section.footer}</p>}
            </section>
          )
        })}
      </div>
      <div className="flex-none px-4 pb-[max(34px,var(--safe-bottom))] pt-4">
        <button
          type="button"
          onClick={apply}
          className={cn('h-13 w-full rounded-[26px] border-0 bg-[rgb(var(--tint))] text-phone-body font-semibold text-[rgb(var(--on-tint))] active:bg-[rgb(var(--tint-pressed))]', focusRing)}
        >
          {count !== undefined ? (resultLabel ?? labels.showResults)(count) : labels.apply}
        </button>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------
// PickerSheet
// ---------------------------------------------------------------------------

/** Above this many options the picker shows a search field. */
export const PICKER_SEARCH_THRESHOLD = 12

export interface PickerSheetProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  options: readonly ChoiceOption[]
  value: string | null
  /** Called with the chosen value; the sheet then closes. */
  onSelect: (value: string) => void
  /** Placeholder for the search field shown on long lists. */
  searchPlaceholder?: string
}

export function PickerSheet({ open, onClose, title, description, options, value, onSelect, searchPlaceholder }: PickerSheetProps) {
  const labels = useHigLabels()
  const [query, setQuery] = useState('')
  const searchable = options.length > PICKER_SEARCH_THRESHOLD

  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setQuery('')
  }

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.description?.toLowerCase().includes(q))
  }, [options, query])

  return (
    <Sheet open={open} onClose={onClose} title={title} description={description} padded={false} closeOnBack closeLabel={labels.close}>
      {searchable && (
        <div className="px-4 pb-1 pt-3">
          <SearchBar value={query} onChange={setQuery} placeholder={searchPlaceholder ?? labels.search} debounceMs={0} minChars={1} />
        </div>
      )}
      <ul role="radiogroup" aria-label={title} className="m-0 list-none divide-y divide-[rgb(var(--border-primary)/0.15)] p-0 pb-2">
        {shown.map((option) => (
          <OptionRow
            key={option.value}
            option={option}
            role="radio"
            checked={option.value === value}
            onSelect={() => {
              onSelect(option.value)
              onClose()
            }}
          />
        ))}
      </ul>
    </Sheet>
  )
}
