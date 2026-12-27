import { attendanceDueNow } from '@edforge/api-client/register-taken'
import { useSchoolSettings } from '@edforge/date-utils'
import { useSchoolClassPeriods } from './useScheduleResources'
import { useSchoolDays } from './useSchoolDays'

/**
 * Whether a class not marked today may be called that yet, on the school's clock.
 * Every page that counts them asks here. `enabled: false` reads nothing.
 */
export function useAttendanceDue(schoolId: string, enabled: boolean): { due: boolean; isLoading: boolean; isError: boolean } {
  const periods = useSchoolClassPeriods(schoolId, enabled)
  const hours = useSchoolDays(schoolId, enabled && periods.data?.items.length === 0)
  const timeZone = useSchoolSettings()?.timezone
  const now = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(new Date())
  return {
    due: !!periods.data && attendanceDueNow(periods.data.items, hours.hours?.startTime, now),
    isLoading: periods.isLoading,
    isError: periods.isError,
  }
}
