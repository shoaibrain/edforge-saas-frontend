import { forwardRef, useEffect, useId, useImperativeHandle, useRef } from 'react'
import { AlertCircle } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { focusFieldById } from './focus-field'

export interface ErrorSummaryItem {
  /** id of the field (or the field group) the error belongs to. */
  fieldId: string
  message: string
}

export interface ErrorSummaryProps {
  /** e.g. "Fix 3 things before you save". */
  title: string
  errors: ErrorSummaryItem[]
  /** Move focus to the summary when errors appear. Default true. */
  autoFocus?: boolean
  className?: string
}

/**
 * ErrorSummary — the list of what to fix, shown at the top of a guided form
 * after a failed save. It is announced (role="alert") and takes focus, and
 * each item moves focus to its field, so the save button never seems to do
 * nothing.
 */
export const ErrorSummary = forwardRef<HTMLDivElement, ErrorSummaryProps>(
  ({ title, errors, autoFocus = true, className }, ref) => {
    const titleId = useId()
    const boxRef = useRef<HTMLDivElement>(null)
    useImperativeHandle(ref, () => boxRef.current as HTMLDivElement)
    const signature = errors.map((e) => `${e.fieldId}:${e.message}`).join('|')

    useEffect(() => {
      if (autoFocus && signature) boxRef.current?.focus()
    }, [autoFocus, signature])

    if (errors.length === 0) return null

    return (
      <div
        ref={boxRef}
        role="alert"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'flex gap-3 rounded-xl border px-4 py-3.5 text-sm outline-none',
          'border-[rgb(var(--state-danger-border)/0.45)] bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
          'focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
          className,
        )}
      >
        <AlertCircle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
        <div className="min-w-0">
          <p id={titleId} className="font-semibold">{title}</p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {errors.map((error) => (
              <li key={`${error.fieldId}:${error.message}`}>
                <a
                  href={`#${error.fieldId}`}
                  className={cn('rounded-sm underline decoration-1 underline-offset-2 hover:decoration-2', focusRing)}
                  onClick={(event) => {
                    if (focusFieldById(error.fieldId)) event.preventDefault()
                  }}
                >
                  {error.message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    )
  },
)
ErrorSummary.displayName = 'ErrorSummary'
