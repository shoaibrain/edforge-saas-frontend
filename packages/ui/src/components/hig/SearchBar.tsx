/**
 * SearchBar — the phone search field (#717 spec §3.4). A list puts it in its
 * ListToolbar, beside the one filter button (#756 §6.5). It keeps its own
 * draft and calls `onChange` after the debounce, only for empty text or at
 * least `minChars` characters, so a module's server search sends one request
 * per pause, not per keystroke.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { SERVER_SEARCH_DEBOUNCE_MS, SERVER_SEARCH_MIN_CHARS } from '../data-table/hooks/useServerSearch'
import { SearchPill } from '../page-kit/SearchPill'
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
  autoFocus?: boolean
  /**
   * Take focus once the page has arrived: after the shell's own route focus
   * (which moves to the main landmark a frame after a route change), so a
   * link that promises the search ("Find a student") lands in it.
   */
  focusOnArrival?: boolean
  /** Accessible name when the placeholder is not enough. Defaults to the placeholder. */
  'aria-label'?: string
  /** The longest search the server accepts. */
  maxLength?: number
  /**
   * `field` (default): the phone's 44-high filled field. `pill`: a toolbar's
   * search, SearchPill (ListToolbar `layout="desktop"`).
   */
  shape?: 'field' | 'pill'
  className?: string
}

export function SearchBar({
  value,
  onChange,
  placeholder,
  debounceMs = SERVER_SEARCH_DEBOUNCE_MS,
  minChars = SERVER_SEARCH_MIN_CHARS,
  inputMode = 'search',
  autoFocus,
  focusOnArrival,
  'aria-label': ariaLabel,
  maxLength,
  shape = 'field',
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

  // Two frames: the shell focuses main one frame after the route changes; this lands after it.
  useEffect(() => {
    if (!focusOnArrival) return
    let second = 0
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }))
    })
    return () => {
      cancelAnimationFrame(first)
      cancelAnimationFrame(second)
    }
  }, [focusOnArrival])

  const clear = () => {
    setDraft('')
    committed.current = ''
    onChangeRef.current('')
    inputRef.current?.focus()
  }

  // A toolbar's search is the one shared box; `field` is the phone list's own 44-high one.
  if (shape === 'pill') {
    return (
      <div role="search" className={cn('flex items-center', className)}>
        <SearchPill
          value={draft}
          onChange={setDraft}
          onClear={clear}
          inputRef={inputRef}
          inputMode={inputMode === 'numeric' ? 'numeric' : 'search'}
          autoFocus={autoFocus}
          maxLength={maxLength}
          placeholder={placeholder}
          label={ariaLabel}
          clearLabel={labels.clearSearch}
          className="min-w-0 flex-1"
        />
      </div>
    )
  }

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
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          className="h-11 min-w-0 flex-1 border-0 bg-transparent px-2 text-base text-[rgb(var(--text-primary))] placeholder:text-[rgb(var(--text-secondary))] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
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
    </div>
  )
}
