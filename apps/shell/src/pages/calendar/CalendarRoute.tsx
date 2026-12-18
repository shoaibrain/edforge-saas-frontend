/**
 * The `/calendar` route (#717 CA-01): the calendar page, loaded on demand with
 * its strings. Parents and students read the school calendar on the "me" lens.
 * No rollout flag: the page always exists (S2-11).
 */
import { lazy, Suspense } from 'react'
import { loadNamespaces } from '@edforge/i18n'
import { LoadingScreen } from '../../components/layout/LoadingScreen'

const CalendarPage = lazy(() => loadNamespaces('calendar').then(() => import('./index')))

export function CalendarRoute() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <CalendarPage />
    </Suspense>
  )
}
