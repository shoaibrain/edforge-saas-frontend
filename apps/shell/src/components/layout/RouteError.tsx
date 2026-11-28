/**
 * The router's error page (W1). A tab opened before a deploy asks for chunks
 * that no longer exist: that error reloads the page once (handleChunkLoadError,
 * as the remote modules already do) and says so. If a reload already happened
 * moments ago, or the error is something else, the person gets a real page in
 * their language with a way forward — never the bare "Something went wrong!".
 */
import { useEffect, useState } from 'react'
import { useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { Home, RefreshCw } from 'lucide-react'
import { Button } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { handleChunkLoadError, isChunkLoadError } from '@/lib/chunk-error-handler'

export function RouteError({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation('errors')
  const { t: tNav } = useTranslation('nav')
  const router = useRouter()
  const stale = isChunkLoadError(error)
  const [reloading, setReloading] = useState(false)

  useEffect(() => {
    if (handleChunkLoadError(error)) setReloading(true)
  }, [error])

  if (reloading) {
    return (
      <div role="status" className="flex min-h-[60vh] items-center justify-center p-6 text-sm text-[rgb(var(--text-secondary))]">
        {tNav('routeError.updating')}
      </div>
    )
  }

  const retry = () => {
    if (stale) {
      window.location.reload()
      return
    }
    reset()
    void router.invalidate()
  }

  return (
    <div role="alert" className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="flex max-w-md flex-col items-center gap-3 text-center">
        <h1 className="m-0 text-xl font-semibold text-[rgb(var(--text-primary))]">{stale ? tNav('routeError.newVersion') : t('generic')}</h1>
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{stale ? tNav('routeError.newVersionBody') : t('genericDescription')}</p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
          <Button variant="outline" onClick={() => (window.location.href = '/')}>
            <Home className="h-4 w-4" aria-hidden="true" />
            {t('goHome')}
          </Button>
          <Button onClick={retry}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {stale ? tNav('routeError.reload') : t('tryAgain')}
          </Button>
        </div>
      </div>
    </div>
  )
}
