/**
 * The field (`.k-field`): a token for where the search starts ("In invoices",
 * "For Ethan Carter") that can be cleared to search everything, a hint that
 * is never an empty box, the combobox, and Cancel on a phone.
 */
import { forwardRef, type KeyboardEventHandler, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { cn, focusRing } from '../../../utils'

export interface SearchFieldProps {
  query: string
  onQuery: (query: string) => void
  /** "Try a name", "Try a phone number". */
  hint: string
  token?: ReactNode
  onClearToken?: () => void
  clearTokenLabel?: string
  /** The listbox this combobox drives, and its active option. */
  listId: string
  activeId?: string
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>
  /** A phone shows Cancel beside the field. */
  onCancel?: () => void
  cancelLabel?: string
  label?: string
  sheet?: boolean
}

export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  { query, onQuery, hint, token, onClearToken, clearTokenLabel = 'Search everything', listId, activeId, onKeyDown, onCancel, cancelLabel = 'Cancel', label = 'Search for a student, parent, teacher, class or invoice', sheet = false },
  ref,
) {
  return (
    <label className={cn(
      'relative isolate flex h-15 flex-none items-center gap-2.5 px-4.5 text-text-secondary',
      sheet && 'mt-2 h-14 pl-4 pr-3 before:absolute before:inset-y-2 before:left-3 before:right-21 before:-z-10 before:rounded-xl before:bg-background-tertiary before:content-[""]',
    )}>
      <Search aria-hidden="true" className={cn('h-5 w-5 flex-none', sheet && 'ml-2')} />
      {token && (
        <span className="inline-flex h-7.5 flex-none items-center gap-1 whitespace-nowrap rounded-full bg-tint-soft pl-3 pr-1 text-sm font-semibold leading-4.5 text-tint-ink">
          {token}
          {onClearToken && (
            <button type="button" aria-label={clearTokenLabel} onClick={onClearToken}
              className={cn('-m-0.5 grid h-7 w-7 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-inherit', focusRing)}>
              <X aria-hidden="true" className="h-4.5 w-4.5" />
            </button>
          )}
        </span>
      )}
      <span className="relative flex h-full min-w-0 flex-1 items-center">
        {!query && (
          <span aria-hidden="true" className={cn('pointer-events-none absolute left-0 top-1/2 -mt-3 whitespace-nowrap text-lg leading-6 text-text-tertiary', sheet && 'text-phone-body')}>
            {hint}
          </span>
        )}
        {/* eslint-disable-next-line edforge-design-system/prefer-ui-form-controls -- the search combobox sits bare in the panel's field row (.k-field), with no field box or label of its own */}
        <input
          ref={ref}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          aria-label={label}
          data-clarity-mask="true"
          autoComplete="off"
          spellCheck={false}
          className={cn('min-w-0 flex-1 border-0 bg-transparent p-0 text-lg leading-6 text-text-primary outline-none', sheet && 'text-phone-body')}
        />
      </span>
      {onCancel && (
        <button type="button" onClick={onCancel}
          className={cn('h-11 cursor-pointer border-0 bg-transparent pl-4.5 pr-1 text-phone-body leading-5.5 text-tint', focusRing)}>
          {cancelLabel}
        </button>
      )}
    </label>
  )
})
