/** The counter's words for money, dates and methods, so every view says them one way. */
import { useTranslation } from '@edforge/i18n'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../layouts/FinanceLayout'
import { useSchoolTimeZone } from '../../hooks/useSchoolToday'
import { calendarKind, dayLabel, manualMethodLabel, paymentMethodLabel, type ManualMethod } from '../../lib/finance'

export function useCounterWords() {
  const { t, i18n } = useTranslation('payments')
  const settings = useFinanceSettings()
  const lang = i18n.language === 'ne' ? ('ne' as const) : ('en' as const)
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  return {
    k: (key: string, options?: Record<string, unknown>) => t(`counterPage.${key}`, options),
    money: (n: number) => formatWhole(n),
    /** "Feb 26": the year is the screen's own, so it is left out. */
    day: (iso: string) => dayLabel(iso, calendarKind(settings.calendarSystem), lang).replace(/,? \d{4}$/, ''),
    method: (m: ManualMethod) => manualMethodLabel(t, m),
    /** A recorded payment's method, which may be one the counter doesn't take (an online gateway). */
    gateway: (g: string) => paymentMethodLabel(t, g),
    currency: settings.currency,
  }
}

/** A clock time in the school's own zone, for "what was here at". */
export function useReadTime() {
  const { i18n } = useTranslation('payments')
  const timeZone = useSchoolTimeZone()
  return (at: number) => new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date(at))
}
