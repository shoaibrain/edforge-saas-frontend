/**
 * The error card: a danger tile, what did not open, a sentence that says
 * nothing was lost, and the step that fixes it (Try again). `inline` is the
 * block form for one part of a page that failed while the rest loaded
 * (finance's `.f-err`): a `state-danger-bg` band with the step on its right.
 */
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react'
import { CircleAlert, RefreshCw, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { stateButton } from './state-button'

export interface ErrorStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** What did not open: "Students couldn't load". */
  title?: ReactNode
  description?: ReactNode
  /** The buttons: Try again first. */
  action?: ReactNode
  /** Draws the one Try again button when no `action` is given. */
  onRetry?: () => void
  /** `card` (default) and `page` draw the card; `inline` the band inside a page whose other parts loaded. */
  size?: 'inline' | 'card' | 'page'
}

export const ErrorState = forwardRef<HTMLDivElement, ErrorStateProps>(
  ({ className, title, description, action, onRetry, size = 'card', ...props }, ref) => {
    const { t } = useTranslation('common')
    const buttons =
      action ??
      (onRetry ? (
        <button type="button" className={size === 'inline' ? stateButton.plain : stateButton.gray} onClick={onRetry}>
          <RefreshCw aria-hidden="true" />
          {t('states.tryAgain', { defaultValue: 'Try again' })}
        </button>
      ) : null)
    if (size === 'inline') {
      return (
        <div
          ref={ref}
          role="alert"
          className={cn(
            'flex items-start gap-3 rounded-[var(--radius-md)] bg-[rgb(var(--state-danger-bg))] py-3 pl-3.5 pr-3 text-[rgb(var(--text-primary))]',
            className,
          )}
          {...props}
        >
          <TriangleAlert aria-hidden="true" className="mt-px size-5 flex-none text-[rgb(var(--state-danger-fg))]" />
          <div className="min-w-0 flex-1">
            <p className="m-0 font-semibold">{title ?? t('states.error.title', { defaultValue: "This page couldn't open" })}</p>
            {description ? <div className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{description}</div> : null}
          </div>
          {buttons ? <div className="flex flex-none items-center gap-2">{buttons}</div> : null}
        </div>
      )
    }
    return (
      <div
        ref={ref}
        role="alert"
        data-surface=""
        className={cn(
          'flex max-w-160 items-start gap-3.5 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-5 text-left shadow-[var(--shadow-raised)]',
          size === 'page' && 'mt-2',
          className,
        )}
        {...props}
      >
        <span
          aria-hidden="true"
          className="grid size-8 flex-none place-items-center rounded-[var(--radius-sm)] bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))] [&_svg]:size-4"
        >
          <CircleAlert />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h2 className="m-0 text-base font-semibold leading-6 text-[rgb(var(--text-primary))]">
            {title ?? t('states.error.title', { defaultValue: "This page couldn't open" })}
          </h2>
          <div className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
            {description ??
              t('states.error.body', {
                defaultValue: "The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again.",
              })}
          </div>
          {buttons ? <div className="mt-1 flex flex-wrap items-center gap-2">{buttons}</div> : null}
        </div>
      </div>
    )
  },
)

ErrorState.displayName = 'ErrorState'
