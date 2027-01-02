/** A toolbar's search: the drawn filled box (.ef-search, kit/bundle.css). */
import type { InputHTMLAttributes, Ref } from 'react'
import { Search, X } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'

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
  /** What the clear button does, where emptying the text is not all of it. */
  onClear?: () => void
  inputRef?: Ref<HTMLInputElement>
  inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode']
  autoFocus?: boolean
}

export function SearchPill({ value, onChange, placeholder, label, clearLabel = 'Clear search', className, size = 'md', maxLength, onClear, inputRef, inputMode, autoFocus }: SearchPillProps) {
  return (
    <label
      className={cn(
        'flex items-center gap-2 rounded-xl bg-background-tertiary text-text-secondary',
        'focus-within:ring-2 focus-within:ring-[rgb(var(--border-focus))] focus-within:ring-offset-1',
        size === 'md' ? 'h-10 touch:h-11 px-3' : 'h-8 px-3 text-xs',
        className,
      )}
    >
      <Search strokeWidth={1.75} className={size === 'md' ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} aria-hidden="true" />
      {/* eslint-disable-next-line edforge-design-system/prefer-ui-form-controls -- SearchPill is itself the pill-shaped search primitive */}
      <input
        ref={inputRef}
        type="search"
        inputMode={inputMode}
        enterKeyHint="search"
        autoComplete="off"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-label={label ?? placeholder}
        className={cn(
          // The app's own input rule sets 12px, so the drawn size is said on the field itself.
          size === 'md' ? 'text-phone-subhead phone:text-base' : 'text-xs',
          'min-w-0 flex-1 appearance-none border-0 bg-transparent p-0 text-[rgb(var(--text-primary))] shadow-none outline-none ring-0 placeholder:text-[rgb(var(--text-tertiary))] focus:border-0 focus:shadow-none focus:outline-none focus:ring-0 [&::-webkit-search-cancel-button]:hidden',
        )}
      />
      {/* The drawn clear button (.ef-search .qx): a 24px circle in the box's colour, its hit area reaching past it. */}
      {value && (
        <button
          type="button"
          onClick={onClear ?? (() => onChange(''))}
          aria-label={clearLabel}
          className={cn(
            'relative -me-1 grid h-6 w-6 flex-none place-items-center rounded-full border-0 bg-background-tertiary p-0 text-text-secondary hover:text-text-primary after:absolute after:-inset-2 touch:min-h-6! touch:after:-inset-2.5',
            focusRingInset,
          )}
        >
          <X className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden="true" />
        </button>
      )}
    </label>
  )
}
