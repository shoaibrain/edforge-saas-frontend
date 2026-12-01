/**
 * The `/calendar` route's gate (#717 CA-01, FL-01). Flag off: the page does not
 * exist, as before. Parents and students go to their portal's calendar. Staff
 * get the calendar page, loaded on demand with its strings.
 */
import { lazy, Suspense } from 'react'
import { Navigate } from '@tanstack/react-router'
import { useCalendarFlag } from '@edforge/abac'
import { loadNamespaces } from '@edforge/i18n'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { NotFound } from '../../components/layout/NotFound'
import { LoadingScreen } from '../../components/layout/LoadingScreen'
import { portalCalendarPath } from '../../lib/calendar/access'

const CalendarPage = lazy(() => loadNamespaces('calendar').then(() => import('./index')))

export function CalendarRoute() {
  const on = useCalendarFlag('calendarHomes')
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  if (!on) return <NotFound />
  const portal = portalCalendarPath(user, activeSchoolId)
  if (portal) return <Navigate to={portal} replace />
  return (
    <Suspense fallback={<LoadingScreen />}>
      <CalendarPage />
    </Suspense>
  )
}
