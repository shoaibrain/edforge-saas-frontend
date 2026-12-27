/** A pass's moments in the school's own time: "Friday, Feb 12, 2 PM". */
import { useSchoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'

export function usePassWords(timeZone: string | undefined) {
  const { t, i18n } = useTranslation('people')
  const format = (at: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(i18n.language, { ...options, timeZone }).format(new Date(at))
  const today = useSchoolToday()
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  const day = (at: string) => {
    const on = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(new Date(at))
    if (on === today) return t('passes.today')
    if (on === tomorrow) return t('passes.tomorrow')
    return format(at, { weekday: 'long', month: 'short', day: 'numeric' })
  }
  const time = (at: string) => format(at, new Date(at).getUTCMinutes() ? { hour: 'numeric', minute: '2-digit' } : { hour: 'numeric' })
  const when = (at: string) => `${day(at)}, ${time(at)}`
  return {
    day,
    when,
    /** One day says the day once: "Thursday, Feb 11, 10 AM to 1 PM". */
    span: (out: string, back: string) => t('passes.span', { from: when(out), to: day(out) === day(back) ? time(back) : when(back) }),
    asked: (at: string) => t('passes.asked', { when: format(at, { month: 'short', day: 'numeric' }) }),
  }
}
