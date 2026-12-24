/**
 * The `/calendar` route's gate (#717 CA-01). Parents and students go to their
 * portal's calendar. Staff get the calendar page, loaded on demand with its
 * strings. No rollout flag: the page always exists (S2-11).
 */
import { lazy, Suspense } from 'react'
import { Navigate } from '@tanstack/react-router'
import { loadNamespaces } from '@edforge/i18n'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { LoadingScreen } from '../../components/layout/LoadingScreen'
import { portalCalendarPath } from '../../lib/calendar/access'

const CalendarScreen = lazy(() => loadNamespaces('calendar').then(() => import('./CalendarScreen')))

export function CalendarRoute() {
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const portal = portalCalendarPath(user, activeSchoolId)
  if (portal) return <Navigate to={portal} replace />
  return (
    <Suspense fallback={<LoadingScreen />}>
      <CalendarScreen />
    </Suspense>
  )
}
