import { useFinanceSettings, useFinanceSettingsReady } from '../layouts/FinanceLayout'
import { schoolIsoDate } from '../utils/school-date'

/**
 * The school's date. Until the workspace settings arrive the time zone is the
 * fallback seed (UTC), which would be yesterday in Nepal before 05:45, so the
 * browser's own day stands in until then.
 */
export function useSchoolToday(): string {
  const settings = useFinanceSettings()
  const ready = useFinanceSettingsReady()
  return schoolIsoDate(ready ? settings.timezone : undefined)
}
