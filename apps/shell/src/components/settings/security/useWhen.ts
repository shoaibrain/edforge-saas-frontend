import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime, useSchoolDate, useSchoolSettings } from '@edforge/date-utils'

/** "22 Nov 2026, 3:00 PM" in the school's zone and the reader's language. */
export function useWhen() {
  const { i18n } = useTranslation()
  const settings = useSchoolSettings()
  const { format } = useSchoolDate()
  return (iso: string) => `${format(iso, 'medium')}, ${formatSchoolTime(iso, { timeZone: settings?.timezone, language: i18n.language })}`
}
