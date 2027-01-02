/**
 * `/academics/setup/year`: with the v2 frame the address alone shows the drawn
 * settings page (DrawnYear). Anything asked for in the address (`?manage`, a
 * panel, a term, the glance or the first-year form) opens the planner, so
 * closing a term or holiday opened from the page returns to it.
 */
import { useSearch } from '@tanstack/react-router'
import { useAccountBack, useBreakpoint } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { v2FrameOn } from '@/config/nav-v2'
import { useActiveSchool } from '@/lib/shell-context'
import { useSchedulingAccess } from '@/lib/scheduling/access'
import { useSetupBack } from '@/pages/settings/phone/shared'
import SchoolYearPlannerPage from './index'
import { DrawnYearPage } from './DrawnYear'
import type { YearSearch } from './search'

export default function SchoolYearRoute() {
  const search = useSearch({ strict: false }) as YearSearch
  const { activeSchoolId } = useActiveSchool()
  const canEditBell = useSchedulingAccess(activeSchoolId).canEditBell
  const asked = search.manage || search.panel || search.select || search.view
  if (v2FrameOn() && activeSchoolId && canEditBell && !asked) return <DrawnYearPage key={activeSchoolId} schoolId={activeSchoolId} yearId={search.year} termId={search.term} />
  return (
    <>
      {v2FrameOn() && search.manage && <ToSettings />}
      <SchoolYearPlannerPage />
    </>
  )
}

/** The planner on a wide screen has no back of its own; a phone goes back from the dock. */
function ToSettings() {
  const { t } = useTranslation('calendar')
  const phone = useBreakpoint() === 'phone'
  const back = useAccountBack(useSetupBack(t('year.title'), '/academics/setup/year'))
  if (phone) return null
  return (
    <button type="button" className="ef-tlink ml-7 mt-4 self-start" onClick={back.onPress}>
      {back.label}
    </button>
  )
}
