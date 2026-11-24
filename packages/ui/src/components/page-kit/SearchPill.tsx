/** A toolbar search in the same pill shape as PillSelect and the chips. */
import { Search, X } from 'lucide-react'
import { cn } from '../../utils'

export interface SearchPillProps {
  value: string
  onChange: (value: string) => void
  placeholder: string
  /** Accessible name when the placeholder is not enough, e.g. "Search invoices". */
  label?: string
  /** Accessible name of the clear button. */
  clearLabel?: string
  className?: string
  size?: 'md' | 'sm'
  /** The longest search the server accepts. */
  maxLength?: number
}

export function SearchPill({ value, onChange, placeholder, label, clearLabel = 'Clear search', className, size = 'md', maxLength }: SearchPillProps) {
  return (
    <label
      className={cn(
        'flex items-center gap-2 rounded-full border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] text-sm text-[rgb(var(--text-tertiary))]',
        'focus-within:ring-2 focus-within:ring-[rgb(var(--border-focus))] focus-within:ring-offset-1',
        size === 'md' ? 'h-10 px-4' : 'h-8 px-3 text-xs',
        className,
      )}
    >
      <Search className={size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5'} aria-hidden="true" />
      {/* eslint-disable-next-line edforge-design-system/prefer-ui-form-controls -- SearchPill is itself the pill-shaped search primitive */}
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-label={label ?? placeholder}
        className="min-w-0 flex-1 appearance-none border-0 bg-transparent p-0 text-[rgb(var(--text-primary))] shadow-none outline-none ring-0 placeholder:text-[rgb(var(--text-tertiary))] focus:border-0 focus:shadow-none focus:outline-none focus:ring-0 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label={clearLabel}
          className="rounded-full p-0.5 hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </label>
  )
}
