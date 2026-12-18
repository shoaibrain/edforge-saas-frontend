/**
 * What the leave screens need to draw a school's days: the school's weekly
 * days off, its named closures, today, and whether dates read in Bikram Sambat.
 */
import { useMemo } from 'react'
import { addIsoDays, useSchoolToday } from '@edforge/date-utils'
import { useSchoolConfiguration, useSettings, useShell } from '../../../lib/shell-context'
import { usePortalCalendarDates } from '../../../hooks/usePortalCalendarDates'
import { usePortalCurrentAcademicYear } from '../../../hooks/usePortalCurrentAcademicYear'
import { getDefaultSchoolDays } from '../../../components/settings/school-wizard/school-wizard.utils'
import { GUARDIAN_DAYS_AHEAD, GUARDIAN_DAYS_BACK, type ClosedDays } from './leave-days'

export function useLeaveCalendar(schoolId: string, enabled: boolean) {
  const settings = useSettings()
  const config = useSchoolConfiguration()
  const { activeSchoolYear } = useShell()
  const today = useSchoolToday()
  const { data: year } = usePortalCurrentAcademicYear(schoolId)
  const yearId = activeSchoolYear?.id ?? year?.id ?? ''
  const window = useMemo(() => ({ from: addIsoDays(today, -GUARDIAN_DAYS_BACK - 120), to: addIsoDays(today, GUARDIAN_DAYS_AHEAD) }), [today])
  const calendar = usePortalCalendarDates(enabled ? schoolId : '', yearId, window)
  const closed: ClosedDays = useMemo(() => {
    const map = new Map<string, { name?: string }>()
    for (const d of calendar.data?.items ?? []) {
      if (d.isHoliday || !d.isInstructionalDay) map.set(d.date.slice(0, 10), { name: d.name })
    }
    return map
  }, [calendar.data])
  const bs = settings?.calendarSystem === 'bikram_sambat'
  const schoolDays = config?.schoolDays?.length ? config.schoolDays : getDefaultSchoolDays(settings?.calendarSystem ?? 'gregorian')
  return { today, bs, schoolDays, closed }
}
