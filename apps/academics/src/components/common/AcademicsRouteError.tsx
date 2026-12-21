import { RouteError } from '@edforge/ui'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { useAcademicsI18n } from '../../lib/i18n'

/**
 * A page that throws while rendering gets the reviewed route error card (Try
 * again, Back) in Academics' words, with Back landing on Academics, not
 * TanStack's developer error screen.
 */
export function AcademicsRouteError({ error, reset }: ErrorComponentProps) {
  const { t } = useAcademicsI18n()
  return (
    <RouteError
      error={error}
      reset={reset}
      title={t('routeError.title')}
      description={t('routeError.body')}
      onBack={() => window.location.assign('/academics')}
    />
  )
}
