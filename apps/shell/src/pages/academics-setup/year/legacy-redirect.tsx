/**
 * `/settings/school/year` behind `calendarHomes` (FL-01, plan §3.5). Off: the
 * old planner, exactly as before. On: `?step=dates|terms|holidays` (or no
 * step) lands on `/academics/setup/year`, with `panel=terms|holidays`, and
 * `?step=day` on `/academics/setup/periods` (PD-01). "Open in the old planner"
 * on either new page skips the redirect for the rest of the page load.
 */
import { lazy, Suspense } from 'react'
import { Navigate, useSearch } from '@tanstack/react-router'
import { useCalendarFlag } from '@edforge/abac'
import { LoadingScreen } from '@/components/layout/LoadingScreen'
import { isLegacyPlannerAllowed, legacyYearTarget } from './search'

const OldPlanner = lazy(() => import('@/pages/settings/school/year'))

export default function SettingsSchoolYearGate() {
  const homes = useCalendarFlag('calendarHomes')
  const { step } = useSearch({ strict: false }) as { step?: string }
  const redirect = homes && !isLegacyPlannerAllowed()
  if (redirect && step === 'day') return <Navigate to="/academics/setup/periods" replace />
  const target = redirect ? legacyYearTarget(step) : null
  if (target) return <Navigate to="/academics/setup/year" search={target} replace />
  return (
    <Suspense fallback={<LoadingScreen />}>
      <OldPlanner />
    </Suspense>
  )
}
