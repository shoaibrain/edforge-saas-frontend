import { localDigits } from '@edforge/date-utils'

/** "today", "5 days ago", with the number in the language's digits. */
export function daysAgo(t: (k: string, o?: Record<string, unknown>) => string, iso: string | undefined, today: string, language: string | undefined): string | undefined {
  if (!iso) return undefined
  const d = Math.round((Date.parse(today) - Date.parse(iso.slice(0, 10))) / 86_400_000)
  return d <= 0 ? t('time.today') : t('time.daysAgo', { count: d, n: localDigits(d, language) })
}
