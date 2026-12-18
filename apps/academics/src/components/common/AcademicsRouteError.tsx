import { Button, ErrorState } from '@edforge/ui'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { useAcademicsI18n } from '../../lib/i18n'

/**
 * A page that throws while rendering gets a calm in-app card with a retry and
 * a way back, not TanStack's developer error screen.
 */
export function AcademicsRouteError({ reset }: ErrorComponentProps) {
  const { t } = useAcademicsI18n()
  return (
    <ErrorState
      size="page"
      title={t('routeError.title')}
      description={t('routeError.body')}
      action={
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button onClick={reset}>{t('routeError.retry')}</Button>
          <Button variant="outline" onClick={() => window.location.assign('/academics')}>
            {t('routeError.back')}
          </Button>
        </div>
      }
    />
  )
}
