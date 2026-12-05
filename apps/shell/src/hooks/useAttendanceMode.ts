import { useSchoolConfiguration, useTenant } from '../lib/shell-context'
import { attendanceMode } from '../lib/today-cards'

/** The school's attendance policy: its own setting, else its archetype's default. Both come with the first wave. */
export function useAttendanceMode() {
  const config = useSchoolConfiguration() as { attendancePolicy?: unknown } | null
  const { archetype } = useTenant()
  return attendanceMode(config?.attendancePolicy, archetype)
}
