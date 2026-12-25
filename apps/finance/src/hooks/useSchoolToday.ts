import { useFinanceSettings, useFinanceSettingsReady } from '../layouts/FinanceLayout'
import { useFinanceSettingsStatus } from '../layouts/settings-status'
import { isoDateInTimeZone } from '@edforge/date-utils'

/** The school's time zone, or undefined while it is not known (still loading, or the load failed). */
export function useSchoolTimeZone(): string | undefined {
  const settings = useFinanceSettings()
  const ready = useFinanceSettingsReady()
  const { failed } = useFinanceSettingsStatus()
  return ready && !failed && !settings.unread ? settings.timezone : undefined
}

/**
 * The school's date. Until the workspace settings arrive, or when they fail
 * to load, the time zone is the fallback seed (UTC), which would be
 * yesterday in Nepal before 05:45, so the browser's own day stands in.
 */
export function useSchoolToday(): string {
  return isoDateInTimeZone(useSchoolTimeZone())
}
