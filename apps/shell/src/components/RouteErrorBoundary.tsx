/**
 * The router's error page (W1, S1-13, FS-11): the shell router's default error
 * component and the module splats' error component. A tab opened before a
 * deploy asks for chunks that no longer exist: that error reloads the page
 * once (handleChunkLoadError) and says so; offline it is a lost connection, so
 * it gets the card. Any other error gets the one route
 * error card, "This page couldn't open", with Try again and Back.
 *
 * It logs the error's name, the route id and the build id to the console
 * only: no message, no stack, no request, so nothing a person typed or the
 * server returned. Reporting to a server waits for an endpoint.
 */
import { useEffect, useState } from 'react'
import { useRouter, useRouterState, type ErrorComponentProps } from '@tanstack/react-router'
import { RouteError } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { handleChunkLoadError, isChunkLoadError } from '@/lib/chunk-error-handler'
import { buildId } from '@/lib/build-id'
import { endAppStart } from './layout/AppStartLoader'
import { RequestIdRef, readRequestId } from './RequestIdRef'

/** What the console gets: never the message or stack, which can carry data. */
export function routeErrorLog(error: unknown, routeId: string | undefined): { name: string; routeId: string; build: string } {
  const name = error instanceof Error && error.name ? error.name : typeof error
  return { name, routeId: routeId ?? 'unknown', build: buildId() }
}

export function RouteErrorBoundary({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation('nav')
  const router = useRouter()
  const routeId = useRouterState({ select: (s) => s.matches[s.matches.length - 1]?.routeId })
  const chunk = isChunkLoadError(error)
  const stale = chunk && navigator.onLine
  const requestId = readRequestId(error)
  const [reloading, setReloading] = useState(false)

  useEffect(endAppStart, [])
  useEffect(() => {
    if (handleChunkLoadError(error)) setReloading(true)
    else console.error('[EdForge] route error', routeErrorLog(error, routeId))
  }, [error, routeId])

  if (reloading) {
    return (
      <div role="status" className="flex min-h-[60vh] items-center justify-center p-6 text-sm text-[rgb(var(--text-secondary))]">
        {t('routeError.updating')}
      </div>
    )
  }

  const tryAgain = chunk
    ? () => window.location.reload()
    : () => {
        reset()
        void router.invalidate()
      }

  return (
    <RouteError
      reset={tryAgain}
      title={stale ? t('routeError.newVersion') : undefined}
      description={stale ? t('routeError.newVersionBody') : undefined}
    >
      {requestId ? <RequestIdRef requestId={requestId} /> : null}
    </RouteError>
  )
}
