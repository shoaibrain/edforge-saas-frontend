/**
 * The router's error page (W1, S1-13). A tab opened before a deploy asks for
 * chunks that no longer exist: that error reloads the page once
 * (handleChunkLoadError, as the remote modules already do) and says so. Any
 * other error gets a plain page in the person's language with Reload and Go
 * to Today — never the bare "Something went wrong!".
 *
 * It logs the error's name, the route id and the build id to the console
 * only: no message, no stack, no request, so nothing a person typed or the
 * server returned. Reporting to a server waits for an endpoint.
 */
import { useEffect, useState } from 'react'
import { useRouterState, type ErrorComponentProps } from '@tanstack/react-router'
import { Home, RefreshCw } from 'lucide-react'
import { Button } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { handleChunkLoadError, isChunkLoadError } from '@/lib/chunk-error-handler'
import { buildId } from '@/lib/build-id'
import { RequestIdRef, readRequestId } from './RequestIdRef'

/** What the console gets: never the message or stack, which can carry data. */
export function routeErrorLog(error: unknown, routeId: string | undefined): { name: string; routeId: string; build: string } {
  const name = error instanceof Error && error.name ? error.name : typeof error
  return { name, routeId: routeId ?? 'unknown', build: buildId() }
}

export function RouteErrorBoundary({ error }: ErrorComponentProps) {
  const { t } = useTranslation('nav')
  const routeId = useRouterState({ select: (s) => s.matches[s.matches.length - 1]?.routeId })
  const stale = isChunkLoadError(error)
  const requestId = readRequestId(error)
  const [reloading, setReloading] = useState(false)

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

  return (
    <div role="alert" className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="flex max-w-md flex-col items-center gap-3 text-center">
        <h1 className="m-0 text-xl font-semibold text-[rgb(var(--text-primary))]">{stale ? t('routeError.newVersion') : t('routeError.failed')}</h1>
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{stale ? t('routeError.newVersionBody') : t('routeError.failedBody')}</p>
        <RequestIdRef requestId={requestId} />
        <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
          <Button variant="outline" onClick={() => window.location.assign('/home')}>
            <Home className="h-4 w-4" aria-hidden="true" />
            {t('routeError.today')}
          </Button>
          <Button onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {t('routeError.reload')}
          </Button>
        </div>
      </div>
    </div>
  )
}
