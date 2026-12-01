/**
 * What the Preferences page shows on every layout: the clock example and the
 * notification topics. Notifications stay behind PUBLIC_SETTINGS_NOTIFICATIONS
 * until delivery exists (D4, BA6).
 */
import type { NotificationCategorySettings } from '@/services/users.service'

export const notificationsCardEnabled = () => import.meta.env.PUBLIC_SETTINGS_NOTIFICATIONS === 'true'

/**
 * Now, on the workspace clock. date-utils has no 12/24-hour option, so this is
 * Intl; a zone name the server accepted but the browser doesn't know falls
 * back to the device's zone rather than failing the page.
 */
export function clockExample(language: string, timeFormat: '12h' | '24h', timeZone: string): string {
  const options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', hour12: timeFormat === '12h' }
  const locale = language === 'ne' ? 'ne-NP-u-nu-deva' : 'en-GB'
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(new Date())
  } catch {
    return new Intl.DateTimeFormat(locale, options).format(new Date())
  }
}

export const TOPICS = ['announcements', 'attendance', 'grades', 'messages', 'calendar', 'billing'] as const satisfies readonly (keyof NotificationCategorySettings)[]
