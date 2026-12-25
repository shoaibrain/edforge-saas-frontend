import { useSettings } from '../lib/shell-context'

/**
 * The school's time zone for what is shown. When the settings can't be read the
 * zone is left to the device, never the UTC stand-in, and `unread` asks the
 * page to show periods without clock times.
 */
export function useSchoolZone(): { zone: string | undefined; unread: boolean } {
  const settings = useSettings()
  const unread = !!settings.unread
  return { zone: unread ? undefined : settings.timezone ?? undefined, unread }
}
