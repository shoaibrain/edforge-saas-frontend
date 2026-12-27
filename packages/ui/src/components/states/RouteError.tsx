/**
 * The route error card every router uses as its default error component
 * (shell and each module): "This page couldn't open", Try again and Back.
 * Shaped like TanStack Router's ErrorComponentProps so it can be passed as
 * `defaultErrorComponent` directly; it logs only the error's name, never the
 * message or stack, which can carry data.
 *
 * A page that failed while the device was offline tries again by itself when
 * the connection returns, as Try again would: the card holds nothing typed and
 * running the page again saves nothing.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ErrorState } from './ErrorState'
import { stateButton } from './state-button'

export interface RouteErrorProps {
  error?: unknown
  /** The router's reset: runs the route again. Falls back to a reload. */
  reset?: () => void
  title?: ReactNode
  description?: ReactNode
  /** Back: the previous page, or Today when there is none. */
  onBack?: () => void
  /** Extra content under the sentence, e.g. a request reference. */
  children?: ReactNode
}

function goBack() {
  if (window.history.length > 1) window.history.back()
  else window.location.assign('/home')
}

export function RouteError({ error, reset, title, description, onBack, children }: RouteErrorProps) {
  const { t } = useTranslation('common')
  const retry = useRef(reset)
  retry.current = reset
  const [failedOffline] = useState(() => !navigator.onLine)
  useEffect(() => {
    if (!failedOffline) return
    const again = () => (retry.current ?? (() => window.location.reload()))()
    window.addEventListener('online', again, { once: true })
    return () => window.removeEventListener('online', again)
  }, [failedOffline])
  useEffect(() => {
    if (error === undefined) return
    const name = error instanceof Error && error.name ? error.name : typeof error
    console.error('[EdForge] route error', { name })
  }, [error])

  // A page that broke is not a lost connection, unless the device says it is offline.
  const sentence =
    description ??
    (navigator.onLine
      ? t('states.route.body', { defaultValue: 'Something went wrong on this page. Nothing you saved is lost. Try again, or go back.' })
      : t('states.load.body', { defaultValue: 'Check your connection and try again. Nothing you saved is lost.' }))

  return (
    <div className="px-4 py-6 sm:px-6">
      <ErrorState
        size="page"
        title={title ?? t('states.error.title', { defaultValue: "This page couldn't open" })}
        description={
          children ? (
            <>
              {sentence}
              <span className="mt-2 block">{children}</span>
            </>
          ) : (
            sentence
          )
        }
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" className={stateButton.filled} onClick={reset ?? (() => window.location.reload())}>
              <RefreshCw aria-hidden="true" />
              {t('states.tryAgain', { defaultValue: 'Try again' })}
            </button>
            <button type="button" className={stateButton.plain} onClick={onBack ?? goBack}>
              <ChevronLeft aria-hidden="true" />
              {t('states.back', { defaultValue: 'Back' })}
            </button>
          </div>
        }
      />
    </div>
  )
}
