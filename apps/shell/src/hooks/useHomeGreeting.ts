import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { useAuthStore } from '../stores/auth.store'
import { getGreeting } from '../lib/greeting'
import { useSettings } from '../lib/shell-context'

/** The Home greeting and today's date (school calendar), for the header or the phone large title. */
export function useHomeGreeting(): { greeting: string; date: string } {
  const user = useAuthStore((s) => s.user)
  const { t, i18n } = useTranslation('dashboard')
  const settings = useSettings()

  const firstName = user?.displayName || user?.name?.split(' ')[0]
  return {
    greeting: getGreeting(firstName, t, settings.timezone),
    date: formatSchoolDate(schoolToday(settings.timezone), 'weekday', {
      calendar: settings.calendarSystem,
      language: i18n.language,
      secondary: true,
    }),
  }
}
