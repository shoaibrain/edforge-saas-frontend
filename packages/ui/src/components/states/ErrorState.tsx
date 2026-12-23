/**
 * The error states, as the kit draws them. `card` and `page` are the state card
 * (`.errcard`): a wifi-off symbol in the 72px circle, what didn't load, a line
 * that says nothing saved is lost, and one filled Try again. `inline` is the one
 * block of a page that failed while the rest loaded (`.card.blockerr`): its own
 * line in its own place, with a plain Try again.
 */
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react'
import { CircleAlert, RefreshCw, WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { StateCircle } from './EmptyState'
import { stateButton } from './state-button'

export interface ErrorStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** What didn't load: "Couldn't load the staff list". */
  title?: ReactNode
  description?: ReactNode
  /** The buttons, in place of the one Try again. */
  action?: ReactNode
  /** Draws the one Try again button when no `action` is given. */
  onRetry?: () => void
  /** The retry button's words when they aren't "Try again". */
  retryLabel?: ReactNode
  /** `card` (default) and `page` draw the state card; `inline` the block that failed. */
  size?: 'inline' | 'card' | 'page'
}

export const ErrorState = forwardRef<HTMLDivElement, ErrorStateProps>(
  ({ className, title, description, action, onRetry, retryLabel, size = 'card', ...props }, ref) => {
    const { t } = useTranslation('common')
    const inline = size === 'inline'
    const retry = retryLabel ?? t('states.tryAgain', { defaultValue: 'Try again' })
    const buttons =
      action ??
      (onRetry ? (
        <button type="button" className={inline ? stateButton.plain : stateButton.filled} onClick={onRetry}>
          <RefreshCw aria-hidden="true" />
          {retry}
        </button>
      ) : null)
    if (inline) {
      return (
        <div ref={ref} role="alert" className={cn('ef-blockerr', className)} {...props}>
          <CircleAlert aria-hidden="true" />
          <span>
            <span>{title ?? t('states.error.block', { defaultValue: "Couldn't load this part. The rest of the page is up to date." })}</span>
            {description ? <> <span>{description}</span></> : null}
          </span>
          {buttons}
        </div>
      )
    }
    return (
      <div ref={ref} role="alert" className={cn('ef-state', className)} {...props}>
        <StateCircle>
          <WifiOff />
        </StateCircle>
        <h2>{title ?? t('states.load.title', { defaultValue: "Couldn't load this page" })}</h2>
        <p>
          {description ??
            t('states.load.body', { defaultValue: 'Check your connection and try again. Nothing you saved is lost.' })}
        </p>
        {buttons}
      </div>
    )
  },
)

ErrorState.displayName = 'ErrorState'
