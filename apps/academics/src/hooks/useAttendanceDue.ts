import { useSchoolTimetable } from '@edforge/api-client/hooks'
import { attendanceDueNow } from '@edforge/api-client/register-taken'
import { useSchoolSettings, useSchoolToday } from '@edforge/date-utils'
import { useSchoolDays } from './useSchoolDays'

/**
 * Whether a class not marked today may be called that yet, on the school's clock.
 * Every page that counts them asks here. `enabled: false` reads nothing.
 */
export function useAttendanceDue(schoolId: string, enabled: boolean): { due: boolean; isLoading: boolean; isError: boolean } {
  const day = useSchoolTimetable(schoolId, useSchoolToday(), { canRead: enabled })
  const hours = useSchoolDays(schoolId, enabled && !!day.data && !day.data.periods.some((p) => p.endTime))
  const timeZone = useSchoolSettings()?.timezone
  const now = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(new Date())
  return {
    due: !!day.data && attendanceDueNow(day.data.periods, hours.hours?.startTime, now),
    isLoading: enabled && day.state === 'loading',
    isError: enabled && !['loading', 'ready'].includes(day.state),
  }
}
