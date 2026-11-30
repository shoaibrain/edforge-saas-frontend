/**
 * SearchBar — the phone search field with an optional Filters button
 * (#717 spec §3.4). It keeps its own draft and calls `onChange` after the
 * debounce, only for empty text or at least `minChars` characters, so a
 * module's server search sends one request per pause, not per keystroke.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { SERVER_SEARCH_DEBOUNCE_MS, SERVER_SEARCH_MIN_CHARS } from '../data-table/hooks/useServerSearch'
import { useHigLabels } from './labels'

export interface SearchBarProps {
  /** The committed search text (from the URL or the query state). */
  value: string
  /** Called with the trimmed text after the debounce. */
  onChange: (value: string) => void
  /** Plain words, e.g. "Search by name or roll number". */
  placeholder: string
  /** @default SERVER_SEARCH_DEBOUNCE_MS (300) */
  debounceMs?: number
  /** Below this, nothing is sent. @default SERVER_SEARCH_MIN_CHARS (2) */
  minChars?: number
  /** `search` (default) or `numeric` for roll and receipt numbers. */
  inputMode?: 'search' | 'numeric'
  /** When set, a "Filters" button sits at the trailing edge, with this count when above zero. */
  filterCount?: number
  onOpenFilters?: () => void
  autoFocus?: boolean
  /** Accessible name when the placeholder is not enough. Defaults to the placeholder. */
  'aria-label'?: string
  className?: string
}

export function SearchBar({
  value,
  onChange,
  placeholder,
  debounceMs = SERVER_SEARCH_DEBOUNCE_MS,
  minChars = SERVER_SEARCH_MIN_CHARS,
  inputMode = 'search',
  filterCount,
  onOpenFilters,
  autoFocus,
  'aria-label': ariaLabel,
  className,
}: SearchBarProps) {
  const labels = useHigLabels()
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(value)
  const committed = useRef(value)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  // Follow outside changes (back navigation, a cleared filter).
  useEffect(() => {
    if (value !== committed.current) {
      committed.current = value
      setDraft(value)
    }
  }, [value])

  useEffect(() => {
    const next = draft.trim()
    if (next === committed.current) return
    if (next.length > 0 && next.length < minChars) return
    const timer = window.setTimeout(() => {
      committed.current = next
      onChangeRef.current(next)
    }, debounceMs)
    return () => window.clearTimeout(timer)
  }, [draft, debounceMs, minChars])

  const clear = () => {
    setDraft('')
    committed.current = ''
    onChangeRef.current('')
    inputRef.current?.focus()
  }

  const showFilters = onOpenFilters !== undefined

  return (
    <div role="search" className={cn('flex items-center gap-2', className)}>
      <div className="flex h-11 min-w-0 flex-1 items-center rounded-xl bg-[rgb(var(--background-tertiary))] ps-3">
        <Search aria-hidden="true" className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]" />
        <label htmlFor={id} className="sr-only">
          {ariaLabel ?? placeholder}
        </label>
        <input
          // allow-native-form-control: the HIG search field is a bare type=search input inside its own pill; Input adds a second shell
          ref={inputRef}
          id={id}
          type="search"
          inputMode={inputMode === 'numeric' ? 'numeric' : 'search'}
          enterKeyHint="search"
          autoComplete="off"
          autoFocus={autoFocus}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          className="h-11 min-w-0 flex-1 border-0 bg-transparent px-2 text-base text-[rgb(var(--text-primary))] placeholder:text-[rgb(var(--text-tertiary))] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {draft.length > 0 && (
          <button
            type="button"
            onClick={clear}
            aria-label={labels.clearSearch}
            className={cn('grid h-11 w-11 flex-none place-items-center rounded-xl border-0 bg-transparent text-[rgb(var(--text-tertiary))]', focusRingInset)}
          >
            <X aria-hidden="true" className="h-4.5 w-4.5" />
          </button>
        )}
      </div>
      {showFilters && (
        <button
          type="button"
          onClick={onOpenFilters}
          className={cn(
            'flex h-11 flex-none items-center gap-1.5 rounded-xl border-0 bg-transparent px-2 text-base font-medium text-[rgb(var(--tint))]',
            focusRingInset,
          )}
        >
          <SlidersHorizontal aria-hidden="true" className="h-4.5 w-4.5" />
          {filterCount && filterCount > 0 ? labels.filtersCount(filterCount) : labels.filters}
        </button>
      )}
    </div>
  )
}
