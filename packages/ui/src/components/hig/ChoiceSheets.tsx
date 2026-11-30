/**
 * FilterSheet and PickerSheet — the two list sheets every module needs
 * (#717 spec §3.4, §10.5). Both are bottom sheets with full-bleed rows, a
 * check on the chosen option, and Android back closing them.
 *
 * FilterSheet keeps a draft and calls `onApply` once with the whole thing, so
 * filtering costs one request per Apply, not per tap. PickerSheet picks one
 * value and closes (paper, class, leave type, opt-in fee).
 */
import { useId, useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { Button } from '../Button'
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
        onClick={onSelect}
        className={cn(
          'flex w-full items-center gap-3 border-0 bg-transparent px-4 text-left text-[rgb(var(--text-primary))] active:bg-[rgb(var(--background-tertiary))]',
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
  /** Called once with the whole draft. */
  onApply: (value: FilterValue) => void
  /** The values Reset returns the draft to. @default {} */
  resetValue?: Readonly<FilterValue>
  /** When known for the current draft, the button reads "Show 42 results". */
  resultCount?: number
}

export function FilterSheet({ open, onClose, title, sections, value, onApply, resetValue = {}, resultCount }: FilterSheetProps) {
  const labels = useHigLabels()
  const [draft, setDraft] = useState<FilterValue>(() => ({ ...value }))
  const baseId = useId()

  // A fresh draft every time the sheet opens (state adjusted during render).
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setDraft({ ...value })
  }

  const toggle = (section: FilterSheetSection, optionValue: string) => {
    setDraft((prev) => {
      if (section.type === 'single') return { ...prev, [section.id]: optionValue }
      const current = Array.isArray(prev[section.id]) ? (prev[section.id] as string[]) : []
      const next = current.includes(optionValue) ? current.filter((v) => v !== optionValue) : [...current, optionValue]
      return { ...prev, [section.id]: next }
    })
  }

  const apply = () => {
    onApply(draft)
    onClose()
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title ?? labels.filters}
      padded={false}
      closeOnBack
      closeLabel={labels.close}
      footer={
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="lg" onClick={() => setDraft({ ...resetValue })}>
            {labels.reset}
          </Button>
          <Button size="lg" className="flex-1" onClick={apply}>
            {resultCount !== undefined ? labels.showResults(resultCount) : labels.apply}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4 py-3">
        {sections.map((section) => {
          const headingId = `${baseId}-${section.id}`
          const selected = draft[section.id]
          const isChecked = (v: string) => (Array.isArray(selected) ? selected.includes(v) : selected === v)
          return (
            <section key={section.id} aria-labelledby={headingId} className="flex flex-col">
              <h3 id={headingId} className="ef-hig-section-header m-0 px-4 pb-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))]">
                {section.label}
              </h3>
              <ul
                role={section.type === 'single' ? 'radiogroup' : 'group'}
                aria-labelledby={headingId}
                className="m-0 list-none divide-y divide-[rgb(var(--border-primary)/0.15)] p-0"
              >
                {section.options.map((option) => (
                  <OptionRow
                    key={option.value}
                    option={option}
                    role={section.type === 'single' ? 'radio' : 'checkbox'}
                    checked={isChecked(option.value)}
                    onSelect={() => toggle(section, option.value)}
                  />
                ))}
              </ul>
              {section.footer && <p className="m-0 px-4 pt-1.5 text-xs leading-snug text-[rgb(var(--text-tertiary))]">{section.footer}</p>}
            </section>
          )
        })}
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
